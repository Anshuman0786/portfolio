"""Shared constants for the whole scene."""
import math
from mathutils import Vector

Z0 = 24.0                      # plateau height the observatory stands on (m)
SUN_ELEV = math.radians(5.5)   # low golden-hour sun
SUN_AZ = math.radians(68.0)    # east-north-east: behind-right of the building
SUN_DIR = Vector((math.cos(SUN_ELEV) * math.cos(SUN_AZ),
                  math.cos(SUN_ELEV) * math.sin(SUN_AZ),
                  math.sin(SUN_ELEV)))
