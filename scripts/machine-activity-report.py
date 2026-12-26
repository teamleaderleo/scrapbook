#!/usr/bin/env python3
"""Two-second activity sample, once per minute. No arguments, titles, or paths leave the host."""
from __future__ import annotations

import argparse
import datetime as dt
import importlib.machinery
import importlib.util
import json
import math
import os
import plistlib
import re
import resource
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit, urlunsplit

GIB = 1024**3
MIB = 1024**2
MAX_POWER_WATTS = 500.0
POWERCAP_ROOT = Path("/sys/class/powercap")


def command(*args: str) -> str:
    return subprocess.run(args, capture_output=True, text=True, check=True, timeout=4,
                          env={**os.environ, "LC_ALL": "C"}).stdout


def helper():
    names = ["mac-health-report.py"] if sys.platform == "darwin" else ["big-red-health-report.py", "big-red-health-report"]
    for name in names:
        path = Path(__file__).resolve().with_name(name)
        if path.is_file():
            loader = importlib.machinery.SourceFileLoader("health_helper", str(path))
            spec = importlib.util.spec_from_loader(loader.name, loader)
            module = importlib.util.module_from_spec(spec)
            loader.exec_module(module)
            return module
    raise RuntimeError("Installed health collector is missing")


def cpu_list(value: str) -> set[int]:
    result: set[int] = set()
    for part in value.strip().split(","):
        match = re.fullmatch(r"(\d+)(?:-(\d+))?", part)
        if not match:
            raise ValueError("Invalid CPU list")
        first, last = int(match[1]), int(match[2] or match[1])
        if not 0 <= first <= last < 1024:
            raise ValueError("CPU list is out of range")
        result.update(range(first, last + 1))
    return result


def linux_topology(root: Path = Path("/sys/bus/event_source/devices")) -> dict[int, str]:
    result = {}
    for device, kind in (("cpu_core", "performance"), ("cpu_atom", "efficiency"), ("cpu_lowpower", "low-power-efficiency")):
        try:
            for cpu in cpu_list((root / device / "cpus").read_text()):
                result[cpu] = kind
        except (OSError, ValueError):
            continue
    return result


def mac_topology(document: list[dict[str, Any]]) -> dict[int, str]:
    result = {}
    for parent in document:
        for cpu in parent.get("IORegistryEntryChildren", []):
            index = cpu.get("logical-cpu-id")
            kind = cpu.get("cluster-type", b"").rstrip(b"\0")
            if isinstance(index, int) and 0 <= index < 1024:
                result[index] = {b"P": "performance", b"E": "efficiency"}.get(kind, "unknown")
    return result


def linux_ticks(root: Path = Path("/proc/stat")) -> dict[int, tuple[int, int]]:
    result = {}
    for line in root.read_text().splitlines():
        fields = line.split()
        if not re.fullmatch(r"cpu\d+", fields[0]):
            continue
        # guest counters are already included in user/nice.
        values = [int(value) for value in fields[1:9]]
        result[int(fields[0][3:])] = (sum(values), values[3] + values[4])
    return result


def linux_memory(path: Path = Path("/proc/meminfo")) -> dict[str, Any]:
    values = {match[1]: int(match[2]) / 1024**2 for line in path.read_text().splitlines()
              if (match := re.match(r"^(\w+):\s+(\d+)\s+kB$", line))}
    total, available = values["MemTotal"], values["MemAvailable"]
    stall = None
    try:
        match = re.search(r"^full avg10=([\d.]+)", Path("/proc/pressure/memory").read_text(), re.M)
        stall = float(match[1]) if match else None
    except OSError:
        pass
    return dict(total_gib=round(total, 3), used_gib=round(total-available, 3), available_gib=round(available, 3),
                swap_used_gib=round(values.get("SwapTotal", 0)-values.get("SwapFree", 0), 3),
                swap_total_gib=round(values.get("SwapTotal", 0), 3), wired_gib=None, compressed_gib=None,
                pressure="unknown", pressure_stall_percent=stall)


def linux_disk() -> tuple[int, int] | None:
    read = write = count = 0
    for line in Path("/proc/diskstats").read_text().splitlines():
        fields = line.split()
        if len(fields) < 10 or not (Path("/sys/block") / fields[2] / "device").exists():
            continue
        read += int(fields[5]) * 512
        write += int(fields[9]) * 512
        count += 1
    return (read, write) if count else None


def mac_disk() -> tuple[int, int] | None:
    document = plistlib.loads(command("ioreg", "-a", "-r", "-l", "-c", "IOBlockStorageDriver").encode())
    stats = [entry["Statistics"] for entry in document if "Statistics" in entry]
    return (sum(entry.get("Bytes (Read)", 0) for entry in stats), sum(entry.get("Bytes (Write)", 0) for entry in stats)) if stats else None


def power_reading(watts: float, scope: str, source: str, quality: str = "measured") -> dict[str, Any] | None:
    if not isinstance(watts, (int, float)) or isinstance(watts, bool) or not math.isfinite(watts):
        return None
    if not 0 < watts <= MAX_POWER_WATTS:
        return None
    return dict(watts=round(watts, 3), scope=scope, source=source, quality=quality)


def empty_power() -> dict[str, Any]:
    return dict(primary=None, platform=None, package=None, system_load=None,
                adapter_input=None, battery_flow=None)


def parsed_rapl_domains(document: Any) -> list[dict[str, Any]]:
    domains = []
    seen = set()
    if not isinstance(document, list) or len(document) > 8:
        return domains
    for item in document:
        if not isinstance(item, dict):
            continue
        name, energy, maximum = item.get("name"), item.get("energy_uj"), item.get("max_energy_range_uj")
        if name not in {"psys", "package-0"} or name in seen:
            continue
        if not all(isinstance(value, int) and not isinstance(value, bool) for value in (energy, maximum)):
            continue
        if not 0 <= energy < maximum or maximum <= 0:
            continue
        domains.append(dict(name=name, energy_uj=energy, max_energy_range_uj=maximum, key=name))
        seen.add(name)
    return domains


def rapl_energy_snapshot(root: Path = POWERCAP_ROOT) -> dict[str, Any]:
    raw_domains = []
    try:
        entries = list(root.iterdir())
    except OSError:
        entries = []
    for entry in entries:
        try:
            name = (entry / "name").read_text().strip()
            if name not in {"psys", "package-0"}:
                continue
            energy = int((entry / "energy_uj").read_text())
            maximum = int((entry / "max_energy_range_uj").read_text())
            raw_domains.append(dict(name=name, energy_uj=energy, max_energy_range_uj=maximum))
        except (OSError, ValueError):
            continue
    domains = parsed_rapl_domains(raw_domains)
    if root == POWERCAP_ROOT and not any(domain["name"] == "psys" for domain in domains):
        # Big Red's kernel keeps counters root-only. The fixed sudo helper emits only these numbers.
        try:
            privileged = parsed_rapl_domains(json.loads(command(
                "/usr/bin/sudo", "-n", "/usr/local/sbin/big-red-powercap-read")))
            if privileged:
                domains = privileged
        except (OSError, ValueError, subprocess.SubprocessError):
            pass
    return dict(captured_at=time.monotonic(), domains=domains)


def rapl_delta_watts(before: int, after: int, maximum: int, elapsed: float) -> float | None:
    if not all(isinstance(value, int) and not isinstance(value, bool) for value in (before, after, maximum)):
        return None
    if not math.isfinite(elapsed) or elapsed <= 0 or maximum <= 0:
        return None
    if not 0 <= before < maximum or not 0 <= after < maximum or before == after:
        return None
    if after < before:
        # A wrap crosses the top of the advertised range. A random backwards jump is a reset.
        if before < maximum * 0.9 or after > maximum * 0.1:
            return None
        delta = maximum - before + after
    else:
        delta = after - before
    watts = delta / 1_000_000 / elapsed
    return watts if 0 < watts <= MAX_POWER_WATTS else None


def linux_rapl_power(before: dict[str, Any] | None) -> dict[str, Any]:
    result = empty_power()
    if not before:
        return result
    after = rapl_energy_snapshot()
    elapsed = after["captured_at"] - before["captured_at"]
    candidates: dict[str, list[float]] = {"psys": [], "package-0": []}
    after_by_entry = {domain["key"]: domain for domain in after["domains"]}
    for old in before["domains"]:
        new = after_by_entry.get(old["key"])
        if not new or new["name"] != old["name"] or new["max_energy_range_uj"] != old["max_energy_range_uj"]:
            continue
        watts = rapl_delta_watts(old["energy_uj"], new["energy_uj"], old["max_energy_range_uj"], elapsed)
        if watts is not None:
            candidates[old["name"]].append(watts)
    # Some kernels expose the same package through more than one RAPL interface. They overlap.
    platform = power_reading(candidates["psys"][0], "platform", "intel-rapl-psys") if candidates["psys"] else None
    package = power_reading(candidates["package-0"][0], "cpu-package", "intel-rapl-package") if candidates["package-0"] else None
    result.update(platform=platform, package=package, primary=platform or package)
    return result


def numeric(value: Any) -> float | None:
    return float(value) if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) else None


def signed_apple_integer(value: Any) -> int | None:
    if not isinstance(value, int) or isinstance(value, bool):
        return None
    # ioreg plists may surface negative SMC values directly or wrapped at 16, 32, or 64 bits.
    for bits in (64, 32, 16):
        top = 1 << bits
        if top // 2 < value < top:
            value -= top
            break
    return value


def close_power(left_mw: float, right_mw: float) -> bool:
    return abs(left_mw - right_mw) <= max(250.0, 0.2 * max(abs(left_mw), abs(right_mw)))


def apple_power(document: Any) -> dict[str, Any]:
    result = empty_power()
    battery = next((entry for entry in document if isinstance(entry, dict)), {}) if isinstance(document, list) else {}
    telemetry = battery.get("PowerTelemetryData", {}) if isinstance(battery, dict) else {}
    if not isinstance(telemetry, dict):
        telemetry = {}

    system_in_mw = numeric(telemetry.get("SystemPowerIn"))
    voltage_mv = numeric(telemetry.get("SystemVoltageIn", telemetry.get("SystemInputVoltage")))
    current_ma = numeric(telemetry.get("SystemCurrentIn", telemetry.get("SystemInputCurrent")))
    adapter = None
    if system_in_mw is not None and voltage_mv is not None and current_ma is not None:
        calculated_mw = voltage_mv * current_ma / 1000
        if 0 < system_in_mw <= MAX_POWER_WATTS * 1000 and close_power(system_in_mw, calculated_mw):
            adapter = power_reading(system_in_mw / 1000, "adapter-input", "apple-power-telemetry")

    direct_battery_mw = signed_apple_integer(telemetry.get("BatteryPower"))
    voltage = numeric(battery.get("Voltage"))
    amperage = signed_apple_integer(battery.get("InstantAmperage", battery.get("Amperage")))
    calculated_battery_mw = voltage * amperage / 1000 if voltage is not None and amperage is not None else None
    battery_mw = None
    if direct_battery_mw is not None and calculated_battery_mw is not None:
        if close_power(direct_battery_mw, calculated_battery_mw):
            battery_mw = float(direct_battery_mw)
    elif direct_battery_mw is not None:
        battery_mw = float(direct_battery_mw)
    elif calculated_battery_mw is not None:
        battery_mw = calculated_battery_mw
    battery_flow = None
    if battery_mw:
        battery_flow = power_reading(abs(battery_mw) / 1000,
                                     "battery-output" if battery_mw < 0 else "battery-input",
                                     "apple-battery-flow")

    load_mw = numeric(telemetry.get("SystemLoad"))
    system_load = None
    if load_mw is not None and 0 < load_mw <= MAX_POWER_WATTS * 1000:
        expected_mw = system_in_mw - battery_mw if adapter is not None and battery_mw is not None else None
        if expected_mw is None or close_power(load_mw, expected_mw):
            system_load = power_reading(load_mw / 1000, "whole-system", "apple-power-telemetry")

    result.update(system_load=system_load, adapter_input=adapter, battery_flow=battery_flow)
    result["primary"] = system_load or (battery_flow if battery_flow and battery_flow["scope"] == "battery-output" else None) or adapter
    return result


def apple_power_sample() -> dict[str, Any]:
    document = plistlib.loads(command("ioreg", "-a", "-r", "-c", "AppleSmartBattery").encode())
    return apple_power(document)


def linux_power_supply(root: Path = Path("/sys/class/power_supply")) -> dict[str, Any]:
    result = empty_power()
    adapter_candidates = []
    battery_candidates = []
    try:
        supplies = list(root.iterdir())
    except OSError:
        return result
    for supply in supplies:
        try:
            kind = (supply / "type").read_text().strip()
        except OSError:
            continue
        if kind not in {"Mains", "USB", "USB_C", "Battery"}:
            continue
        def read_number(name: str) -> float | None:
            try:
                return numeric(int((supply / name).read_text()))
            except (OSError, ValueError):
                return None
        power_uw = read_number("power_now")
        voltage_uv, current_ua = read_number("voltage_now"), read_number("current_now")
        calculated_watts = voltage_uv * abs(current_ua) / 1e12 if voltage_uv is not None and current_ua is not None else None
        watts = power_uw / 1e6 if power_uw is not None else calculated_watts
        if watts is None or (power_uw is not None and calculated_watts is not None and not close_power(power_uw / 1000, calculated_watts * 1000)):
            continue
        if kind == "Battery":
            try:
                status = (supply / "status").read_text().strip()
            except OSError:
                status = ""
            scope = {"Discharging": "battery-output", "Charging": "battery-input"}.get(status)
            reading = power_reading(watts, scope, "linux-power-supply") if scope else None
            if reading:
                battery_candidates.append(reading)
        else:
            online = read_number("online")
            reading = power_reading(watts, "adapter-input", "linux-power-supply") if online == 1 else None
            if reading:
                adapter_candidates.append(reading)
    adapter = max(adapter_candidates, key=lambda value: value["watts"], default=None)
    battery_flow = max(battery_candidates, key=lambda value: value["watts"], default=None)
    result.update(adapter_input=adapter, battery_flow=battery_flow)
    result["primary"] = adapter or (battery_flow if battery_flow and battery_flow["scope"] == "battery-output" else None)
    return result


def cpu_time(value: str) -> float:
    days, _, clock = value.rpartition("-")
    parts = [float(part) for part in clock.split(":")]
    if len(parts) not in (2, 3):
        raise ValueError("Unrecognized process CPU time")
    return (int(days) * 86400 if days else 0) + sum(part * 60**index for index, part in enumerate(reversed(parts)))


def process_snapshot() -> dict[int, tuple[float, float, str, str]] | None:
    if sys.platform == "darwin":
        try:
            output = command("ps", "-axo", "pid=,rss=,time=,lstart=,comm=")
            result = {}
            for line in output.splitlines():
                fields = line.split(None, 8)
                if len(fields) == 9:
                    pid, rss, ticks = fields[:3]
                    name = fields[8]
                    # basename only; never collect command arguments or executable paths in reports.
                    result[int(pid)] = (cpu_time(ticks), int(rss)/1024, Path(name).name, " ".join(fields[3:8]))
            return result
        except (OSError, ValueError, subprocess.SubprocessError):
            return None
    result = {}
    ticks_per_second = os.sysconf("SC_CLK_TCK")
    page_mib = os.sysconf("SC_PAGE_SIZE") / MIB
    try:
        paths = list(Path("/proc").glob("[0-9]*/stat"))
    except OSError:
        return None
    for path in paths:
        try:
            value = path.read_text()
            left, right = value.index("("), value.rindex(")")
            fields = value[right+2:].split()
            # start time distinguishes recycled PIDs.
            result[int(path.parent.name)] = ((int(fields[11])+int(fields[12]))/ticks_per_second,
                                             max(0, int(fields[21]))*page_mib, value[left+1:right], fields[19])
        except (OSError, ValueError, IndexError):
            continue
    return result


def top_processes(before, after, elapsed: float):
    if before is None or after is None:
        return None
    rows = []
    for pid, (ticks, rss, name, identity) in after.items():
        old = before.get(pid)
        cpu = (ticks-old[0])/elapsed if old and old[3] == identity and ticks >= old[0] else None
        safe_name = re.sub(r"[\x00-\x1f\x7f]", "", name)[:80] or "unknown"
        rows.append(dict(pid=pid, name=safe_name, cpu_cores=round(cpu, 3) if cpu is not None else None, rss_mib=round(rss, 2)))
    by_cpu = sorted(rows, key=lambda row: row["cpu_cores"] or 0, reverse=True)[:10]
    by_memory = sorted(rows, key=lambda row: row["rss_mib"], reverse=True)[:10]
    return list({row["pid"]: row for row in by_cpu + by_memory}.values())


def rates(before, after, seconds):
    if before is None or after is None:
        return (None, None)
    return tuple(round((new-old) / MIB / seconds, 3) if new >= old else None for old, new in zip(before, after))


def collect(sample_seconds: float = 2.0) -> dict[str, Any]:
    started = time.monotonic()
    def cpu_used():
        return sum(resource.getrusage(kind).ru_utime + resource.getrusage(kind).ru_stime
                   for kind in (resource.RUSAGE_SELF, resource.RUSAGE_CHILDREN))
    cpu_started = cpu_used()
    module = helper()
    mac = sys.platform == "darwin"
    if mac:
        try:
            topology = mac_topology(plistlib.loads(command("ioreg", "-p", "IODeviceTree", "-a", "-r", "-l", "-n", "cpus").encode()))
        except (OSError, ValueError, subprocess.SubprocessError):
            topology = {}
        model = module.sysctl("machdep.cpu.brand_string")
        def read_cpu():
            return {index: (sum(values), values[2]) for index, values in enumerate(module.mach_cpu_ticks())}
        def read_network():
            return module.network_bytes(command("netstat", "-ibn"))
        read_disk = mac_disk
    else:
        topology = linux_topology()
        model = next((line.split(":", 1)[1].strip() for line in Path("/proc/cpuinfo").read_text().splitlines() if line.startswith("model name")), "CPU")
        read_cpu, read_network, read_disk = linux_ticks, module.network_counters, linux_disk
    def optional(read):
        try:
            return read()
        except (OSError, ValueError, subprocess.SubprocessError):
            return None
    before_processes = process_snapshot()
    process_started = time.monotonic()
    before_network = optional(read_network)
    network_started = time.monotonic()
    before_disk = optional(read_disk)
    disk_started = time.monotonic()
    before_cpu = read_cpu()
    before_rapl = None if mac else optional(rapl_energy_snapshot)
    sample_started = time.monotonic()
    time.sleep(sample_seconds)
    after_cpu = read_cpu()
    elapsed = time.monotonic() - sample_started
    after_network = optional(read_network)
    network_elapsed = time.monotonic() - network_started
    after_disk = optional(read_disk)
    disk_elapsed = time.monotonic() - disk_started
    after_processes = process_snapshot()
    process_elapsed = time.monotonic() - process_started
    cores = []
    for index, (total, idle) in after_cpu.items():
        if index not in before_cpu:
            raise ValueError("CPU topology changed during sampling")
        previous_total, previous_idle = before_cpu[index]
        delta = total-previous_total
        if delta <= 0 or idle < previous_idle:
            raise ValueError("CPU counters reset during sampling")
        cores.append(dict(id=index, kind=topology.get(index, "unknown"), used_percent=round(max(0, min(100, 100*(delta-idle+previous_idle)/delta)), 2)))
    if mac:
        vm_stat = command("vm_stat")
        total_bytes = int(module.sysctl("hw.memsize"))
        used_percent, total = module.memory_usage(total_bytes, vm_stat)
        size, pages = module.vm_pages(vm_stat)
        swap_used, swap_total = module.swap_usage(module.sysctl("vm.swapusage"))
        try:
            pressure = {1: "normal", 2: "warning", 4: "critical"}.get(int(module.sysctl("kern.memorystatus_vm_pressure_level")), "unknown")
        except (OSError, ValueError, subprocess.SubprocessError):
            pressure = "unknown"
        memory = dict(total_gib=total, used_gib=round(total*used_percent/100, 3), available_gib=round(total*(1-used_percent/100), 3),
                      swap_used_gib=swap_used, swap_total_gib=swap_total,
                      wired_gib=round(pages.get("Pages wired down", 0)*size/GIB, 3),
                      compressed_gib=round(pages.get("Pages occupied by compressor", 0)*size/GIB, 3),
                      pressure=pressure, pressure_stall_percent=None)
    else:
        memory = linux_memory()
    rx, tx = rates(before_network, after_network, network_elapsed)
    read, write = rates(before_disk, after_disk, disk_elapsed)
    vm = None if mac else module.windows_vm()
    if vm and vm.get("source") != "libvirt":
        vm = None
    if mac:
        power = optional(apple_power_sample) or empty_power()
    else:
        power = linux_rapl_power(before_rapl)
        supply_power = optional(linux_power_supply) or empty_power()
        power["adapter_input"] = supply_power["adapter_input"]
        power["battery_flow"] = supply_power["battery_flow"]
        if power["primary"] is None:
            power["primary"] = supply_power["primary"]
    panel = None
    if not mac:
        panel_reader = getattr(module, "panel_backlight_state", None)
        observed_panel = optional(panel_reader) if callable(panel_reader) else None
        if isinstance(observed_panel, dict) and observed_panel.get("source") == "sysfs-backlight":
            panel = observed_panel
    result = dict(schema_version=1, host="macbook-air" if mac else "big-red",
                  checked_at=dt.datetime.now(dt.timezone.utc).isoformat(), sample_seconds=round(elapsed, 3),
                  cpu=dict(model=model[:100], cores=cores), memory=memory,
                  network=dict(rx_mib_s=rx, tx_mib_s=tx), disk=dict(read_mib_s=read, write_mib_s=write),
                  panel=panel, power=power, process_count=len(after_processes) if after_processes is not None else None,
                  processes=top_processes(before_processes, after_processes, process_elapsed),
                  vm=vm, observer=dict(cpu_ms=round((cpu_used()-cpu_started)*1000, 2), wall_ms=round((time.monotonic()-started)*1000, 2)))
    return result


def activity_url(value: str) -> str:
    parsed = urlsplit(value)
    path = parsed.path.rstrip("/")
    if path not in {"/api/machine-health/ingest", "/functions/v1/scrapbook-ingest/machine-health/ingest"}:
        raise ValueError("Expected the existing machine health ingest URL")
    return urlunsplit((parsed.scheme, parsed.netloc, path.removesuffix("/ingest") + "/activity/ingest", "", ""))


def deliver(report, send, state: Path):
    """Accept one short-lived pairing hint. No credentials or process rows on disk."""
    now = dt.datetime.fromisoformat(report["checked_at"]).timestamp()
    try:
        cached = json.loads(state.read_bytes()) if state.stat().st_size <= 65536 else {}
        age = now - cached["at"]
        prior = cached.get("sample")
        if not 0 < age < 240 or cached["host"] != report["host"]:
            cached, prior = {}, None
    except (OSError, KeyError, ValueError, TypeError, AttributeError):
        cached, prior = {}, None

    def remember(value):
        state.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=state.parent, delete=False) as tmp:
            try:
                tmp.write(json.dumps(value, separators=(",", ":")).encode())
                tmp.close()
                os.replace(tmp.name, state)
            finally:
                Path(tmp.name).unlink(missing_ok=True)

    marker = {"host": report["host"], "at": now}
    if cached.get("pair") and age < 90:
        try:
            remember({**marker, "sample": {**report, "processes": None}})
            return
        except OSError:
            pass  # Read-only home: fall back to immediate delivery.

    pair = (isinstance(prior, dict) and prior.get("processes") is None
            and int(cached["at"] // 60) < int(now // 60))
    try:
        idle = send([prior, report] if pair else report)
    except RuntimeError as exc:
        # A server rollback can leave one pending pair. Preserve the live sample.
        if not pair or not any(code in str(exc) for code in ("HTTP 400", "HTTP 413")):
            raise
        idle = send(report)
    try:
        if idle:
            remember({**marker, "pair": True})
        else:
            state.unlink(missing_ok=True)
    except OSError:
        pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config-file", type=Path)
    parser.add_argument("--print-only", action="store_true")
    parser.add_argument("--summary-only", action="store_true")
    args = parser.parse_args()
    report = collect()
    if args.summary_only:
        print(json.dumps({"host": report["host"], "cpu_groups": {kind: sum(core["kind"] == kind for core in report["cpu"]["cores"]) for kind in {core["kind"] for core in report["cpu"]["cores"]}},
                          "memory": report["memory"], "disk": report["disk"], "panel": report["panel"], "power": report["power"], "process_count": report["process_count"], "named_rows": len(report["processes"] or []), "observer": report["observer"]}))
        return
    if args.print_only:
        print(json.dumps(report))
        return
    state = Path.home() / ".cache" / "scrapbook" / "activity-pair.json"
    module = helper()
    if sys.platform == "darwin":
        if args.config_file is None:
            raise ValueError("Existing resource reporter configuration is required")
        url, secret = module.load_credentials(args.config_file)
        deliver(report, lambda payload: module.send(payload, activity_url(url), secret), state)
    else:
        url = activity_url(os.environ.get("MACHINE_HEALTH_INGEST_URL", ""))
        token = os.environ.get("MACHINE_HEALTH_INGEST_SECRET", "")
        deliver(report, lambda payload: module.post_report(payload, url, token), state)


if __name__ == "__main__":
    try:
        main()
    except (OSError, RuntimeError, ValueError, subprocess.SubprocessError):
        # Never log private process data, credential URLs, or subprocess output.
        print("Activity sample failed", file=sys.stderr)
        raise SystemExit(1)
