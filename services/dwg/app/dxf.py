"""Writing the DXF, and the DWG when a converter is installed."""

import io
import shutil
import subprocess
import tempfile
from pathlib import Path

import ezdxf
from ezdxf.enums import TextEntityAlignment

from .geometry import Plan

LINE_LAYER = "LINHAS"
TEXT_LAYER = "TEXTO"
# `dxf2dwg` is single threaded and slow on a plan with tens of thousands of strokes
# (about 40 s locally for a 32,000-line PPCI sheet, more on a shared Cloud Run CPU).
DWG_TIMEOUT_SECONDS = 240


def to_dxf(plan: Plan) -> bytes:
    """A DXF with the plan's lines and texts, in millimeters (paper size, scale 1:1)."""
    doc = ezdxf.new("R2010", setup=True)
    doc.units = ezdxf.units.MM
    doc.layers.add(LINE_LAYER, color=7)
    doc.layers.add(TEXT_LAYER, color=2)
    space = doc.modelspace()
    for line in plan.lines:
        space.add_line((line.x1, line.y1), (line.x2, line.y2), dxfattribs={"layer": LINE_LAYER})
    for text in plan.texts:
        entity = space.add_text(
            text.value,
            height=max(text.height, 0.5),
            dxfattribs={"layer": TEXT_LAYER, "insert": (text.x, text.y)},
        )
        if text.width:
            # Fit keeps the height and stretches the letters between the two points.
            entity.set_placement(
                (text.x, text.y), (text.x + text.width, text.y), align=TextEntityAlignment.FIT
            )
    stream = io.StringIO()
    doc.write(stream)
    return stream.getvalue().encode("utf-8")


def dwg_converter() -> str | None:
    """The `dxf2dwg` program of LibreDWG, when installed."""
    return shutil.which("dxf2dwg")


def dxf_to_dwg(dxf: bytes) -> bytes:
    """Converts with LibreDWG's `dxf2dwg`; raises RuntimeError when it is missing or fails."""
    program = dwg_converter()
    if program is None:
        raise RuntimeError("dxf2dwg is not installed")
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / "plan.dxf"
        target = Path(folder) / "plan.dwg"
        source.write_bytes(dxf)
        result = subprocess.run(
            [program, "-y", "-o", str(target), str(source)],
            capture_output=True,
            timeout=DWG_TIMEOUT_SECONDS,
        )
        if result.returncode != 0 or not target.exists():
            raise RuntimeError("dxf2dwg failed")
        return target.read_bytes()
