"""The DWG step gets enough time for a large plan. Runs without LibreDWG: the program is faked."""

import subprocess
from pathlib import Path

from app import dxf
from app.dxf import DWG_TIMEOUT_SECONDS, dxf_to_dwg


def test_dxf2dwg_may_run_for_minutes_on_a_large_plan(monkeypatch):
    seen = {}

    def fake_run(command, **kwargs):
        seen["timeout"] = kwargs["timeout"]
        Path(command[-2]).write_bytes(b"AC1015")  # the `-o` target
        return subprocess.CompletedProcess(command, 0)

    monkeypatch.setattr(dxf.shutil, "which", lambda name: "/usr/bin/dxf2dwg")
    monkeypatch.setattr(dxf.subprocess, "run", fake_run)

    assert dxf_to_dwg(b"0\nEOF\n") == b"AC1015"
    assert seen["timeout"] == DWG_TIMEOUT_SECONDS
    assert DWG_TIMEOUT_SECONDS >= 180
