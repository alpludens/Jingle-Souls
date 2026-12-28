"""
Low-Poly Game-Ready 3D Boss Builder: Green Krampus-Grinch Monster ("Belfry Fiend")
Refined v2: Seamless shoulder mantle drape with continuous jagged snow-fur trim,
sculpted beast hands & curved claws, darker shadowed sockets with fiery amber eyes,
gnarled thick antler-horns, well-spaced bronze bells, and naturally draped shredded cape.
"""

import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_BLEND = os.path.join(SCRIPT_DIR, "green_monster.blend")
OUT_GLB = os.path.join(PROJECT_ROOT, "public", "models", "green_monster.glb")
PREVIEW_DIR = os.path.join(SCRIPT_DIR, "previews")
os.makedirs(PREVIEW_DIR, exist_ok=True)
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)


# =============================================================================
# 1. CLEAN SCENE & PBR MATERIALS
# =============================================================================

def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 30
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0


def create_material(name, base_color, roughness=0.75, metallic=0.0,
                    emission=None, emission_strength=0.0, double_sided=False,
                    use_vertex_color=True):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links

    bsdf = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic

    if use_vertex_color:
        vcol = nodes.new('ShaderNodeVertexColor')
        vcol.layer_name = "Col"
        vcol.location = (-460, 260)

        mix = nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1.0
        mix.inputs['A'].default_value = (*base_color, 1.0)
        mix.location = (-220, 260)

        links.new(vcol.outputs['Color'], mix.inputs['B'])
        links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
    else:
        bsdf.inputs['Base Color'].default_value = (*base_color, 1.0)

    if emission is not None and emission_strength > 0.0:
        if 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = (*emission, 1.0)
        if 'Emission Strength' in bsdf.inputs:
            bsdf.inputs['Emission Strength'].default_value = emission_strength

    return mat


def build_materials():
    return {
        'fur_main': create_material(
            'Mat_FurGreen', (0.19, 0.31, 0.065), roughness=0.86, metallic=0.02
        ),
        'fur_light': create_material(
            'Mat_FurLime', (0.33, 0.48, 0.095), roughness=0.82, metallic=0.02
        ),
        'fur_dark': create_material(
            'Mat_FurMossDark', (0.065, 0.12, 0.028), roughness=0.92, metallic=0.02
        ),
        'socket_dark': create_material(
            'Mat_EyeSocketDark', (0.032, 0.055, 0.018), roughness=0.95, metallic=0.0,
            use_vertex_color=False
        ),
        'cloak_red': create_material(
            'Mat_CloakCrimson', (0.34, 0.038, 0.048), roughness=0.84, metallic=0.04,
            double_sided=True
        ),
        'cloak_trim': create_material(
            'Mat_SnowFurTrim', (0.76, 0.74, 0.69), roughness=0.92, metallic=0.0
        ),
        'horn': create_material(
            'Mat_HornDark', (0.075, 0.062, 0.054), roughness=0.66, metallic=0.08
        ),
        'thorn': create_material(
            'Mat_ThornCrown', (0.05, 0.045, 0.038), roughness=0.76, metallic=0.05
        ),
        'bell': create_material(
            'Mat_BellBronze', (0.46, 0.31, 0.12), roughness=0.40, metallic=0.80,
            double_sided=True
        ),
        'chain': create_material(
            'Mat_ChainIron', (0.15, 0.17, 0.20), roughness=0.46, metallic=0.84
        ),
        'eye_glow': create_material(
            'Mat_EyeGlowAmber', (1.0, 0.50, 0.02), roughness=0.14, metallic=0.0,
            emission=(1.0, 0.42, 0.01), emission_strength=6.0, use_vertex_color=False
        ),
        'pupil': create_material(
            'Mat_PupilDark', (0.04, 0.01, 0.002), roughness=0.18, metallic=0.0,
            use_vertex_color=False
        ),
        'teeth': create_material(
            'Mat_TeethBone', (0.78, 0.71, 0.49), roughness=0.44, metallic=0.04
        ),
        'mouth': create_material(
            'Mat_MouthCavity', (0.09, 0.016, 0.022), roughness=0.68, metallic=0.0
        ),
        'claw': create_material(
            'Mat_ClawDark', (0.07, 0.058, 0.045), roughness=0.40, metallic=0.16
        ),
        'ice': create_material(
            'Mat_FrostIce', (0.58, 0.84, 0.98), roughness=0.14, metallic=0.12,
            emission=(0.24, 0.48, 0.68), emission_strength=0.45
        ),
    }


# =============================================================================
# 2. BMESH SCULPTING HELPERS
# =============================================================================

class MonsterBuilder:
    def __init__(self, mat_dict):
        self.mat_keys = list(mat_dict.keys())
        self.mat_index = {k: i for i, k in enumerate(self.mat_keys)}
        self.mats = mat_dict

        self.bm = bmesh.new()
        self.deform_layer = self.bm.verts.layers.deform.new()
        self.color_layer = self.bm.loops.layers.color.new("Col")
        self.group_names = []
        self.group_index = {}

    def gid(self, bone_name):
        if bone_name not in self.group_index:
            self.group_index[bone_name] = len(self.group_names)
            self.group_names.append(bone_name)
        return self.group_index[bone_name]

    def assign_weights(self, verts, weights):
        total = sum(weights.values())
        if total <= 1e-6:
            return
        norm = {self.gid(k): v / total for k, v in weights.items() if v > 1e-5}
        for v in verts:
            dvert = v[self.deform_layer]
            for gi, w in norm.items():
                dvert[gi] = w

    def _set_face_props(self, faces, mat_key, shade_fn=None, smooth=False):
        mi = self.mat_index[mat_key]
        for f in faces:
            f.material_index = mi
            f.smooth = smooth
            for loop in f.loops:
                c = shade_fn(loop.vert.co, f.normal) if shade_fn else self.default_shade(loop.vert.co, f.normal)
                loop[self.color_layer] = (
                    max(0.0, min(1.0, c[0])),
                    max(0.0, min(1.0, c[1])),
                    max(0.0, min(1.0, c[2])),
                    1.0,
                )

    @staticmethod
    def default_shade(co, normal):
        up_dot = normal.z * 0.5 + 0.5
        front_dot = (-normal.y) * 0.5 + 0.5
        height_t = max(0.0, min(1.0, co.z / 3.4))
        v = 0.62 + 0.28 * up_dot + 0.08 * front_dot + 0.08 * height_t
        return (v, v * 1.01, v * 0.98)

    def add_loft(self, rings, mat_key, weights_per_ring, cap_start=True, cap_end=True,
                 smooth=False, shade_fn=None):
        n_rings = len(rings)
        n_seg = len(rings[0])
        bm_rings = []
        for r_idx, pts in enumerate(rings):
            ring_verts = [self.bm.verts.new(p) for p in pts]
            self.assign_weights(ring_verts, weights_per_ring[r_idx])
            bm_rings.append(ring_verts)

        created_faces = []
        for r in range(n_rings - 1):
            r0 = bm_rings[r]
            r1 = bm_rings[r + 1]
            for i in range(n_seg):
                j = (i + 1) % n_seg
                try:
                    created_faces.append(self.bm.faces.new((r0[i], r0[j], r1[j], r1[i])))
                except ValueError:
                    pass

        if cap_start and n_seg >= 3:
            cv = self.bm.verts.new(sum(rings[0], Vector()) / n_seg)
            self.assign_weights([cv], weights_per_ring[0])
            for i in range(n_seg):
                j = (i + 1) % n_seg
                try:
                    created_faces.append(self.bm.faces.new((bm_rings[0][j], bm_rings[0][i], cv)))
                except ValueError:
                    pass

        if cap_end and n_seg >= 3:
            cv = self.bm.verts.new(sum(rings[-1], Vector()) / n_seg)
            self.assign_weights([cv], weights_per_ring[-1])
            for i in range(n_seg):
                j = (i + 1) % n_seg
                try:
                    created_faces.append(self.bm.faces.new((bm_rings[-1][i], bm_rings[-1][j], cv)))
                except ValueError:
                    pass

        self.bm.normal_update()
        bmesh.ops.recalc_face_normals(self.bm, faces=created_faces)
        self._set_face_props(created_faces, mat_key, shade_fn=shade_fn, smooth=smooth)
        return bm_rings

    def add_profile_tube(self, spine_pts, radii_xy, n_seg, mat_key, weights_per_ring,
                         cap_start=True, cap_end=True, smooth=False, shade_fn=None,
                         profile_mod=None):
        rings = []
        n = len(spine_pts)
        prev_up = Vector((0.0, -1.0, 0.0))

        for i, p in enumerate(spine_pts):
            if i == 0:
                tangent = (spine_pts[1] - spine_pts[0]).normalized()
            elif i == n - 1:
                tangent = (spine_pts[-1] - spine_pts[-2]).normalized()
            else:
                tangent = (spine_pts[i + 1] - spine_pts[i - 1]).normalized()

            if tangent.length < 1e-6:
                tangent = Vector((0, 0, 1))

            ref = Vector((1.0, 0.0, 0.0)) if abs(tangent.x) < 0.85 else Vector((0.0, 1.0, 0.0))
            if abs(tangent.dot(prev_up)) < 0.92:
                side_y = (prev_up - tangent * prev_up.dot(tangent)).normalized()
                side_x = side_y.cross(tangent).normalized()
            else:
                side_x = tangent.cross(ref).normalized()
                side_y = tangent.cross(side_x).normalized()
            prev_up = side_y

            rx, ry = radii_xy[i]
            ring = []
            for s in range(n_seg):
                ang = (2.0 * math.pi * s) / n_seg
                if profile_mod is not None:
                    lx, ly = profile_mod(i, ang, rx, ry)
                else:
                    lx, ly = math.cos(ang) * rx, math.sin(ang) * ry
                ring.append(p + side_x * lx + side_y * ly)
            rings.append(ring)

        return self.add_loft(
            rings, mat_key, weights_per_ring,
            cap_start=cap_start, cap_end=cap_end, smooth=smooth, shade_fn=shade_fn
        )

    def add_spike(self, base_pos, tip_pos, base_rx, base_ry, n_sides, mat_key, weights,
                  mid_bend=None, shade_fn=None):
        axis = tip_pos - base_pos
        if axis.length < 1e-5:
            return
        t = axis.normalized()
        ref = Vector((0, 0, 1)) if abs(t.z) < 0.85 else Vector((1, 0, 0))
        bx = t.cross(ref).normalized()
        by = t.cross(bx).normalized()

        base_ring = []
        for i in range(n_sides):
            ang = 2.0 * math.pi * i / n_sides
            pt = base_pos + bx * (math.cos(ang) * base_rx) + by * (math.sin(ang) * base_ry)
            base_ring.append(self.bm.verts.new(pt))
        self.assign_weights(base_ring, weights)

        created = []
        if mid_bend is not None:
            mid_pos = base_pos.lerp(tip_pos, 0.52) + mid_bend
            mid_ring = []
            for i in range(n_sides):
                ang = 2.0 * math.pi * i / n_sides
                pt = mid_pos + bx * (math.cos(ang) * base_rx * 0.52) + by * (math.sin(ang) * base_ry * 0.52)
                mid_ring.append(self.bm.verts.new(pt))
            self.assign_weights(mid_ring, weights)

            tip_v = self.bm.verts.new(tip_pos)
            self.assign_weights([tip_v], weights)

            for i in range(n_sides):
                j = (i + 1) % n_sides
                try:
                    created.append(self.bm.faces.new((base_ring[i], base_ring[j], mid_ring[j], mid_ring[i])))
                    created.append(self.bm.faces.new((mid_ring[i], mid_ring[j], tip_v)))
                except ValueError:
                    pass
        else:
            tip_v = self.bm.verts.new(tip_pos)
            self.assign_weights([tip_v], weights)
            for i in range(n_sides):
                j = (i + 1) % n_sides
                try:
                    created.append(self.bm.faces.new((base_ring[i], base_ring[j], tip_v)))
                except ValueError:
                    pass

        try:
            created.append(self.bm.faces.new(list(reversed(base_ring))))
        except ValueError:
            pass

        self.bm.normal_update()
        bmesh.ops.recalc_face_normals(self.bm, faces=created)
        self._set_face_props(created, mat_key, shade_fn=shade_fn, smooth=False)

    def add_ellipsoid(self, center, scale_xyz, rot_euler, u_seg, v_seg, mat_key, weights,
                      smooth=False, shade_fn=None):
        mat = Matrix.Translation(center) @ rot_euler.to_matrix().to_4x4() @ Matrix.Diagonal((*scale_xyz, 1.0))
        res = bmesh.ops.create_uvsphere(
            self.bm, u_segments=u_seg, v_segments=v_seg, radius=1.0, matrix=mat
        )
        verts = res['verts']
        self.assign_weights(verts, weights)
        vset = set(verts)
        faces = [f for f in self.bm.faces if all(v in vset for v in f.verts)]
        self.bm.normal_update()
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        self._set_face_props(faces, mat_key, shade_fn=shade_fn, smooth=smooth)
        return verts

    def add_chain_link(self, center, rot_euler, radius_x, radius_z, tube_r, mat_key, weights):
        n_loop = 8
        n_tube = 4
        rot_m = rot_euler.to_matrix()
        rings = []
        for i in range(n_loop):
            a = 2.0 * math.pi * i / n_loop
            ca, sa = math.cos(a), math.sin(a)
            p_world = center + rot_m @ Vector((ca * radius_x, 0.0, sa * radius_z))
            r_world = rot_m @ Vector((ca, 0.0, sa)).normalized()
            n_world = rot_m @ Vector((0.0, 1.0, 0.0))

            ring = []
            for j in range(n_tube):
                b = 2.0 * math.pi * j / n_tube + math.pi * 0.25
                pt = p_world + r_world * (math.cos(b) * tube_r) + n_world * (math.sin(b) * tube_r)
                ring.append(self.bm.verts.new(pt))
            self.assign_weights(ring, weights)
            rings.append(ring)

        created = []
        for i in range(n_loop):
            r0 = rings[i]
            r1 = rings[(i + 1) % n_loop]
            for j in range(n_tube):
                k = (j + 1) % n_tube
                try:
                    created.append(self.bm.faces.new((r0[j], r0[k], r1[k], r1[j])))
                except ValueError:
                    pass
        self.bm.normal_update()
        bmesh.ops.recalc_face_normals(self.bm, faces=created)
        self._set_face_props(created, mat_key, smooth=False)

    def add_bell(self, top_pos, scale, tilt_euler, bone_name):
        rot_m = tilt_euler.to_matrix()
        weights = {bone_name: 1.0}
        n_seg = 10

        profile = [
            (0.00, 0.026),
            (-0.04, 0.082),
            (-0.11, 0.102),
            (-0.22, 0.122),
            (-0.31, 0.162),
            (-0.37, 0.212),
            (-0.38, 0.182),
            (-0.28, 0.122),
        ]
        rings = []
        for z_off, rad in profile:
            ring = []
            for s in range(n_seg):
                a = 2.0 * math.pi * s / n_seg
                local = Vector((math.cos(a) * rad * scale, math.sin(a) * rad * scale, z_off * scale))
                ring.append(top_pos + rot_m @ local)
            rings.append(ring)

        def bell_shade(co, normal):
            u = normal.z * 0.5 + 0.5
            v = 0.60 + 0.38 * u
            return (v * 1.06, v * 0.98, v * 0.86)

        self.add_loft(
            rings, 'bell', [weights] * len(rings),
            cap_start=True, cap_end=True, smooth=False, shade_fn=bell_shade
        )

        loop_pos = top_pos + rot_m @ Vector((0.0, 0.0, 0.032 * scale))
        self.add_chain_link(
            loop_pos, tilt_euler, 0.040 * scale, 0.046 * scale, 0.015 * scale, 'bell', weights
        )

        clapper_ball = top_pos + rot_m @ Vector((0.0, 0.0, -0.38 * scale))
        self.add_ellipsoid(
            clapper_ball, (0.044 * scale, 0.044 * scale, 0.050 * scale),
            tilt_euler, 6, 5, 'chain', weights
        )


# =============================================================================
# 3. BUILD REFINED MONSTER ANATOMY & PROPS
# =============================================================================

def build_monster_mesh(builder: MonsterBuilder):
    """
    Refined v2 ~3.85m hunched green Krampus-Grinch boss in Blender coordinates:
    - Faces -Y (exports as +Z in Three.js)
    - Clawed feet rest flat on Z = 0.0
    """

    def fur_body_shade(co, normal):
        up = normal.z * 0.5 + 0.5
        h_boost = max(0.0, min(1.0, (co.z - 1.1) / 1.9))
        v = 0.52 + 0.34 * up + 0.18 * h_boost
        return (v * 0.96, v * 1.05, v * 0.86)

    def cloak_shade(co, normal):
        up = normal.z * 0.5 + 0.5
        fold = math.sin(co.x * 8.0 + co.z * 3.0) * 0.07
        v = 0.56 + 0.34 * up + fold
        return (v * 1.06, v * 0.88, v * 0.90)

    # -------------------------------------------------------------------------
    # A. HUNCHED MUSCULAR TORSO & PELVIS (Z: 1.38 -> 2.88)
    # -------------------------------------------------------------------------
    torso_spec = [
        (0.06,  1.38, 0.30, 0.24, {'Pelvis': 1.0}),
        (0.05,  1.56, 0.36, 0.28, {'Pelvis': 0.85, 'Spine': 0.15}),
        (0.03,  1.78, 0.34, 0.27, {'Pelvis': 0.30, 'Spine': 0.70}),
        (-0.01, 2.02, 0.41, 0.32, {'Spine': 0.80, 'Chest': 0.20}),
        (-0.08, 2.28, 0.55, 0.38, {'Spine': 0.25, 'Chest': 0.75}),
        (-0.14, 2.54, 0.62, 0.40, {'Chest': 1.0}),
        (-0.17, 2.74, 0.48, 0.35, {'Chest': 0.75, 'Neck': 0.25}),
        (-0.23, 2.88, 0.24, 0.22, {'Chest': 0.20, 'Neck': 0.80}),
    ]

    n_torso = 12
    torso_rings = []
    torso_weights = []
    for r_i, (cy, cz, rx, ry, w) in enumerate(torso_spec):
        ring = []
        for s in range(n_torso):
            ang = (2.0 * math.pi * s) / n_torso
            ca, sa = math.cos(ang), math.sin(ang)
            x = ca * rx
            y = sa * ry
            if r_i in (4, 5):
                if sa < -0.2:
                    pect_bump = (1.0 - abs(ca) * 0.45) * 0.075
                    cleft = 0.04 if abs(ca) < 0.22 else 0.0
                    y -= (pect_bump - cleft)
                elif sa > 0.2:
                    y += (1.0 - abs(ca) * 0.5) * 0.11
            elif r_i == 6 and sa > 0.15:
                y += 0.12
            ring.append(Vector((x, cy + y, cz)))
        torso_rings.append(ring)
        torso_weights.append(w)

    builder.add_loft(torso_rings, 'fur_main', torso_weights, shade_fn=fur_body_shade)

    # Shaggy chest & torso fur tufts
    chest_tufts = [
        (Vector((0.0, -0.47, 2.40)), Vector((0.0, -0.55, 2.18)), 0.085, 0.055, {'Chest': 1.0}),
        (Vector((-0.18, -0.45, 2.36)), Vector((-0.22, -0.52, 2.15)), 0.075, 0.050, {'Chest': 1.0}),
        (Vector((0.18, -0.45, 2.36)), Vector((0.22, -0.52, 2.15)), 0.075, 0.050, {'Chest': 1.0}),
        (Vector((0.0, -0.35, 2.02)), Vector((0.0, -0.42, 1.84)), 0.070, 0.045, {'Spine': 1.0}),
        (Vector((-0.16, -0.33, 1.98)), Vector((-0.20, -0.39, 1.80)), 0.060, 0.042, {'Spine': 1.0}),
        (Vector((0.16, -0.33, 1.98)), Vector((0.20, -0.39, 1.80)), 0.060, 0.042, {'Spine': 1.0}),
    ]
    for b, t, rx, ry, w in chest_tufts:
        builder.add_spike(b, t, rx, ry, 4, 'fur_light', w)

    # -------------------------------------------------------------------------
    # B. FIERCE SCULPTED HEAD: DARK SOCKETS, FIERY AMBER EYES, WIDE GRIN & JAW
    # -------------------------------------------------------------------------
    head_c = Vector((0.0, -0.35, 3.07))
    hw = {'Head': 1.0}
    jw = {'Jaw': 1.0}

    # Unified angular Grinch-Krampus skull (built-in high sculpted cheekbones, no pasted balls!)
    skull_spec = [
        (-0.20, 0.08, 0.18, 0.18),
        (-0.10, -0.02, 0.30, 0.28),  # wide smiling cheeks integrated into skull!
        (0.01,  -0.04, 0.30, 0.28),  # flared sharp cheekbones
        (0.13,  0.00, 0.26, 0.26),  # brow ridge
        (0.24,  0.04, 0.21, 0.22),  # upper skull
        (0.33,  0.07, 0.12, 0.13),  # crown top
    ]
    n_skull = 14
    skull_rings = []
    for r_i, (zo, yo, rx, ry) in enumerate(skull_spec):
        ring = []
        for s in range(n_skull):
            ang = 2.0 * math.pi * s / n_skull
            ca, sa = math.cos(ang), math.sin(ang)
            x = ca * rx
            y = sa * ry
            if r_i == 1 and sa < -0.1:
                x *= 1.15
                y -= 0.095 * (-sa)  # wide grinning Grinch upper lip/cheeks
            elif r_i == 2 and sa < -0.15:
                if abs(ca) < 0.22:
                    y -= 0.065  # prominent upturned nose bridge
                elif 0.22 <= abs(ca) <= 0.72:
                    y += 0.065  # deep dark eye socket cavity!
                else:
                    x *= 1.12
                    y -= 0.045  # sharp flared cheekbone ridge
            elif r_i == 3 and sa < -0.2:
                y -= 0.088 * (-sa)  # heavy overhanging angry brow
            ring.append(head_c + Vector((x, yo + y, zo)))
        skull_rings.append(ring)

    def face_shade(co, normal):
        up = normal.z * 0.5 + 0.5
        front = (-normal.y) * 0.5 + 0.5
        # Darken right around eye sockets for intense brooding glare!
        dx_eye = min(abs(co.x - 0.12), abs(co.x + 0.12))
        dz_eye = abs(co.z - (head_c.z + 0.05))
        eye_dist = math.hypot(dx_eye, dz_eye)
        socket_ao = 0.45 if (co.y < head_c.y - 0.18 and eye_dist < 0.115) else 1.0
        v = (0.58 + 0.26 * up + 0.18 * front) * socket_ao
        return (v * 0.96, v * 1.06, v * 0.84)

    builder.add_loft(skull_rings, 'fur_main', [hw] * len(skull_rings), shade_fn=face_shade)

    # Sharp V-shaped Angry Furrowed Brow Ridges
    for side in (-1, 1):
        brow_pts = [
            head_c + Vector((side * 0.015, -0.335, 0.052)),
            head_c + Vector((side * 0.115, -0.348, 0.105)),
            head_c + Vector((side * 0.235, -0.285, 0.152)),
            head_c + Vector((side * 0.285, -0.175, 0.138)),
        ]
        builder.add_profile_tube(
            brow_pts, [(0.036, 0.034), (0.048, 0.042), (0.044, 0.036), (0.025, 0.022)],
            5, 'fur_light', [hw] * 4
        )

    # Sculpted Grinch Upper Snout / Smile Muzzle + Upturned Nose + Flared Whisker Tufts
    builder.add_ellipsoid(
        head_c + Vector((0.0, -0.335, -0.050)), (0.175, 0.105, 0.058),
        Euler((0.14, 0, 0)), 8, 5, 'fur_light', hw
    )
    builder.add_spike(
        head_c + Vector((0.0, -0.355, -0.005)),
        head_c + Vector((0.0, -0.445, 0.018)),
        0.044, 0.034, 5, 'fur_dark', hw
    )
    for side in (-1, 1):
        # Cheekbone fur flare tufts (clean low-poly Grinch silhouette)
        builder.add_spike(
            head_c + Vector((side * 0.27, -0.16, -0.08)),
            head_c + Vector((side * 0.44, -0.12, -0.15)),
            0.056, 0.038, 4, 'fur_light', hw
        )
        builder.add_spike(
            head_c + Vector((side * 0.26, -0.12, -0.01)),
            head_c + Vector((side * 0.41, -0.06, -0.05)),
            0.046, 0.032, 4, 'fur_main', hw
        )

    # Deep Shadowed Eye Socket Rims + Slanted Fiery Glowing Amber Eyes!
    for side in (-1, 1):
        sock_pos = head_c + Vector((side * 0.118, -0.268, 0.046))
        eye_rot = Euler((0.08, side * 0.26, side * -0.36))
        # Dark sunken socket backdrop so fiery amber eyes glow intensely!
        builder.add_ellipsoid(sock_pos, (0.088, 0.048, 0.054), eye_rot, 8, 6, 'socket_dark', hw)
        eye_pos = head_c + Vector((side * 0.118, -0.292, 0.046))
        builder.add_ellipsoid(eye_pos, (0.062, 0.038, 0.030), eye_rot, 8, 6, 'eye_glow', hw, smooth=True)
        # Sharp vertical cat/demon pupil slit
        pupil_pos = eye_pos + Vector((side * 0.006, -0.034, 0.0))
        builder.add_ellipsoid(pupil_pos, (0.011, 0.012, 0.022), eye_rot, 6, 4, 'pupil', hw)

    # Dark Mouth Cavity
    builder.add_ellipsoid(
        head_c + Vector((0.0, -0.24, -0.128)), (0.215, 0.15, 0.088),
        Euler((0, 0, 0)), 8, 5, 'mouth', hw
    )

    # Upper Row of Wicked Jagged Fangs (10 closely packed razor teeth seated cleanly inside mouth!)
    n_upper_teeth = 10
    for i in range(n_upper_teeth):
        t = (i / (n_upper_teeth - 1)) * 2.0 - 1.0
        ang = t * 0.94
        tx = math.sin(ang) * 0.195
        ty = -math.cos(ang) * 0.155 - 0.212
        tz = -0.106 + (t * t) * 0.028
        fang_len = 0.058 if abs(abs(t) - 0.45) < 0.18 else 0.044
        base = head_c + Vector((tx, ty, tz))
        tip = base + Vector((tx * 0.05, -0.014, -fang_len))
        builder.add_spike(base, tip, 0.018, 0.014, 4, 'teeth', hw)

    # Articulated Lower Jaw + Lower Fangs + Shaggy Chin Beard (Jaw bone!)
    jaw_pts = [
        head_c + Vector((-0.245, -0.17, -0.095)),
        head_c + Vector((-0.18,  -0.315, -0.195)),
        head_c + Vector((0.00,   -0.380, -0.245)),
        head_c + Vector((0.18,   -0.315, -0.195)),
        head_c + Vector((0.245,  -0.17, -0.095)),
    ]
    builder.add_profile_tube(
        jaw_pts, [(0.046, 0.044), (0.056, 0.054), (0.068, 0.064), (0.056, 0.054), (0.046, 0.044)],
        6, 'fur_main', [jw] * 5
    )
    builder.add_ellipsoid(
        head_c + Vector((0.0, -0.24, -0.180)), (0.18, 0.125, 0.045),
        Euler((0.12, 0, 0)), 7, 4, 'mouth', jw
    )

    n_lower_teeth = 10
    for i in range(n_lower_teeth):
        t = (i / (n_lower_teeth - 1)) * 2.0 - 1.0
        ang = t * 1.15
        tx = math.sin(ang) * 0.200
        ty = -math.cos(ang) * 0.145 - 0.200
        tz = -0.190 + (t * t) * 0.068
        fang_len = 0.054 if abs(abs(t) - 0.45) < 0.18 else 0.039
        base = head_c + Vector((tx, ty, tz))
        tip = base + Vector((tx * 0.04, -0.012, fang_len))
        builder.add_spike(base, tip, 0.017, 0.014, 4, 'teeth', jw)

    # Shaggy Grinch Chin Beard Tufts
    builder.add_spike(
        head_c + Vector((0.0, -0.36, -0.235)),
        head_c + Vector((0.0, -0.40, -0.43)),
        0.076, 0.055, 5, 'fur_light', jw
    )
    for side in (-1, 1):
        builder.add_spike(
            head_c + Vector((side * 0.085, -0.335, -0.215)),
            head_c + Vector((side * 0.13, -0.355, -0.365)),
            0.050, 0.038, 4, 'fur_main', jw
        )

    # Long Pointed Swept-Back Goblin/Krampus Ears
    for side in (-1, 1):
        ear_pts = [
            head_c + Vector((side * 0.25, -0.02, 0.04)),
            head_c + Vector((side * 0.39, 0.06, 0.10)),
            head_c + Vector((side * 0.52, 0.15, 0.17)),
            head_c + Vector((side * 0.60, 0.22, 0.22)),
        ]
        builder.add_profile_tube(
            ear_pts, [(0.052, 0.082), (0.040, 0.068), (0.022, 0.040), (0.008, 0.010)],
            5, 'fur_light', [hw] * 4
        )

    # Wild Spiky Flame-like Green Crown Hair rising between horns
    hair_locks = [
        ((0.0, -0.06, 0.28), (0.0, 0.01, 0.70), Vector((0.0, 0.07, 0.0)), 0.088, 'fur_light'),
        ((-0.07, -0.08, 0.27), (-0.12, -0.04, 0.58), Vector((-0.03, 0.04, 0.0)), 0.064, 'fur_main'),
        ((0.07, -0.08, 0.27), (0.13, -0.03, 0.60), Vector((0.03, 0.05, 0.0)), 0.064, 'fur_light'),
        ((-0.04, 0.05, 0.27), (-0.08, 0.16, 0.56), Vector((0.0, 0.06, 0.0)), 0.066, 'fur_main'),
        ((0.05, 0.05, 0.27), (0.09, 0.15, 0.54), Vector((0.0, 0.06, 0.0)), 0.066, 'fur_light'),
        ((0.0, -0.14, 0.25), (0.02, -0.18, 0.49), Vector((0.0, -0.02, 0.0)), 0.054, 'fur_light'),
    ]
    for b_off, t_off, bend, rad, mkey in hair_locks:
        builder.add_spike(
            head_c + Vector(b_off), head_c + Vector(t_off), rad, rad * 0.85, 5, mkey, hw, mid_bend=bend
        )

    # -------------------------------------------------------------------------
    # C. THICK GNARLED ANTLER-HORNS & CROWN OF THORNS
    # -------------------------------------------------------------------------
    for side in (-1, 1):
        asym_z = 0.05 if side == 1 else -0.02
        asym_y = -0.02 if side == 1 else 0.02

        main_horn = [
            head_c + Vector((side * 0.14, -0.06, 0.24)),
            head_c + Vector((side * 0.30, -0.10 + asym_y, 0.35)),
            head_c + Vector((side * 0.42, -0.06 + asym_y, 0.52 + asym_z * 0.5)),
            head_c + Vector((side * 0.44, 0.02, 0.70 + asym_z)),
            head_c + Vector((side * 0.33, 0.07, 0.84 + asym_z)),
            head_c + Vector((side * 0.27, 0.04, 0.94 + asym_z)),
        ]
        builder.add_profile_tube(
            main_horn,
            [(0.078, 0.072), (0.064, 0.060), (0.050, 0.048), (0.038, 0.036), (0.024, 0.022), (0.008, 0.008)],
            5, 'horn', [hw] * len(main_horn)
        )

        # Forward-curving lower antler branch
        tine1 = [
            main_horn[2],
            main_horn[2] + Vector((side * 0.08, -0.13, 0.11)),
            main_horn[2] + Vector((side * 0.10, -0.18, 0.23)),
        ]
        builder.add_profile_tube(tine1, [(0.038, 0.034), (0.024, 0.022), (0.007, 0.007)], 5, 'horn', [hw] * 3)

        # Outward upper gnarled branch
        tine2 = [
            main_horn[3],
            main_horn[3] + Vector((side * 0.13, 0.02, 0.10)),
            main_horn[3] + Vector((side * 0.16, -0.01, 0.21)),
        ]
        builder.add_profile_tube(tine2, [(0.030, 0.028), (0.019, 0.018), (0.007, 0.007)], 5, 'horn', [hw] * 3)

        # Inner crooked spur
        builder.add_spike(
            main_horn[1], main_horn[1] + Vector((-side * 0.06, -0.09, 0.12)),
            0.026, 0.022, 4, 'horn', hw
        )

    # Crown of Thorns wrapped tightly around the brow & horn bases
    n_crown = 16
    for strand in range(2):
        crown_pts = []
        for i in range(n_crown + 1):
            ang = 2.0 * math.pi * (i % n_crown) / n_crown
            wobble = math.sin(ang * 3.0 + strand * 1.7) * 0.024
            r_x = 0.285 + strand * 0.018 + math.cos(ang * 5.0) * 0.012
            r_y = 0.295 + strand * 0.016
            cz = 0.205 + strand * 0.038 + wobble - 0.048 * max(0.0, -math.sin(ang))
            crown_pts.append(head_c + Vector((math.cos(ang) * r_x, math.sin(ang) * r_y - 0.02, cz)))
        builder.add_profile_tube(
            crown_pts, [(0.020, 0.018)] * len(crown_pts), 4, 'thorn', [hw] * len(crown_pts),
            cap_start=False, cap_end=False
        )
    for i in range(18):
        ang = 2.0 * math.pi * i / 18.0 + 0.1
        dir_xy = Vector((math.cos(ang), math.sin(ang), 0.0))
        tilt_z = 0.45 if i % 2 == 0 else -0.35
        base = head_c + Vector((dir_xy.x * 0.285, dir_xy.y * 0.295 - 0.02, 0.215 - 0.045 * max(0.0, -dir_xy.y)))
        tip = base + (dir_xy * 0.10 + Vector((0.0, 0.0, tilt_z * 0.088)))
        builder.add_spike(base, tip, 0.014, 0.012, 3, 'thorn', hw)

    # -------------------------------------------------------------------------
    # D. MASSIVE MUSCULAR ARMS, SEAMLESS SCULPTED CLAWED HANDS, ICICLES & WRIST CHAIN
    #    side = -1 (-X) -> Right Arm (.R) [viewer left -> raised brawling arm + wrist chain]
    #    side = +1 (+X) -> Left Arm (.L)  [viewer right -> long reaching claw hand + icicles]
    # -------------------------------------------------------------------------
    arm_joints = {}
    for side, suf in ((-1, 'R'), (1, 'L')):
        p_sh = Vector((side * 0.62, -0.06, 2.54))
        p_el = Vector((side * 0.96, 0.03, 1.94))
        p_wr = Vector((side * 1.12, -0.14, 1.30))
        p_hd = Vector((side * 1.16, -0.19, 1.08))
        arm_joints[suf] = (p_sh, p_el, p_wr, p_hd)

        w_sh = {f'Shoulder.{suf}': 0.55, f'UpperArm.{suf}': 0.45}
        w_ua = {f'UpperArm.{suf}': 1.0}
        w_el = {f'UpperArm.{suf}': 0.5, f'Forearm.{suf}': 0.5}
        w_fa = {f'Forearm.{suf}': 1.0}
        w_wr = {f'Forearm.{suf}': 0.4, f'Hand.{suf}': 0.6}
        w_hd = {f'Hand.{suf}': 1.0}

        # Continuous loft from shoulder -> bicep -> elbow -> thick forearm -> tapered wrist -> palm!
        arm_pts = [
            Vector((side * 0.46, -0.08, 2.54)),
            p_sh,
            p_sh.lerp(p_el, 0.46) + Vector((side * 0.04, -0.03, 0.02)),
            p_el,
            p_el.lerp(p_wr, 0.36) + Vector((side * 0.04, -0.03, 0.02)),
            p_el.lerp(p_wr, 0.78),
            p_wr,
            p_wr.lerp(p_hd, 0.52),  # seamless wrist -> broad palm transition!
            p_hd,                   # wide knuckle ridge!
        ]
        arm_radii = [
            (0.20, 0.22),
            (0.24, 0.24),
            (0.20, 0.19),
            (0.165, 0.165),
            (0.195, 0.185),
            (0.145, 0.135),
            (0.115, 0.105),
            (0.085, 0.155),  # flattened wide hand palm (thin in X, wide front-to-back in Y!)
            (0.075, 0.170),  # broad knuckle bridge
        ]
        arm_weights = [
            {'Chest': 0.5, f'Shoulder.{suf}': 0.5},
            w_sh, w_ua, w_el, w_fa, w_fa, w_wr, w_hd, w_hd
        ]
        builder.add_profile_tube(arm_pts, arm_radii, 8, 'fur_main', arm_weights, shade_fn=fur_body_shade)

        # Shaggy furry elbow & forearm fringes
        for k in range(4):
            f_t = 0.14 + k * 0.22
            f_base = p_el.lerp(p_wr, f_t) + Vector((side * 0.14, 0.06, 0.0))
            f_tip = f_base + Vector((side * 0.17, 0.09, -0.18))
            builder.add_spike(f_base, f_tip, 0.056, 0.042, 4, 'fur_light' if k % 2 == 0 else 'fur_main', w_fa)

        # 4 Long Gnarled Monster Fingers along the knuckle ridge (facing inward toward body: -side in X!)
        # Index is at front (-Y), pinky at back (+Y); fingers curve menacingly inward (-side)!
        finger_y_offs = [-0.11, -0.035, 0.04, 0.11]
        finger_lens = [0.22, 0.27, 0.26, 0.20]
        for fi, (fy, fl) in enumerate(zip(finger_y_offs, finger_lens)):
            k_base = p_hd + Vector((side * 0.01, fy, 0.01))
            k_mid = k_base + Vector((side * 0.02, fy * 0.32 - 0.03, -fl * 0.52))
            k_tip = k_mid + Vector((-side * 0.085, -0.03, -fl * 0.44))  # curled inward into predator claw!
            builder.add_profile_tube(
                [k_base, k_mid, k_tip],
                [(0.034, 0.030), (0.026, 0.024), (0.019, 0.017)],
                5, 'fur_light', [w_hd] * 3
            )
            claw_tip = k_tip + Vector((-side * 0.095, -0.03, -0.095))
            builder.add_spike(
                k_tip, claw_tip, 0.020, 0.018, 4, 'claw', w_hd,
                mid_bend=Vector((-side * 0.01, -0.01, -0.025))
            )

        # Opposable Thumb emerging naturally from front-inner palm edge (-Y, -side)
        th_base = p_wr.lerp(p_hd, 0.55) + Vector((-side * 0.045, -0.12, 0.01))
        th_mid = th_base + Vector((-side * 0.075, -0.11, -0.09))
        th_tip = th_mid + Vector((-side * 0.04, -0.05, -0.10))
        builder.add_profile_tube(
            [th_base, th_mid, th_tip], [(0.036, 0.034), (0.028, 0.026), (0.020, 0.018)],
            5, 'fur_light', [w_hd] * 3
        )
        builder.add_spike(
            th_tip, th_tip + Vector((side * 0.03, 0.01, -0.095)),
            0.020, 0.018, 4, 'claw', w_hd
        )

        # Forearm Icicles on Left Arm (.L)
        if suf == 'L':
            ice_bases = [
                (p_el.lerp(p_wr, 0.22) + Vector((0.17, 0.02, -0.01)), 0.26, 0.034),
                (p_el.lerp(p_wr, 0.40) + Vector((0.16, -0.04, -0.02)), 0.21, 0.028),
                (p_el.lerp(p_wr, 0.56) + Vector((0.14, 0.05, -0.01)), 0.17, 0.024),
            ]
            for ib, ilen, irad in ice_bases:
                builder.add_spike(ib, ib + Vector((0.04, 0.01, -ilen)), irad, irad, 4, 'ice', w_fa)

        # Heavy Iron Wrist Shackle & Hanging Broken Chain on Right Forearm (.R)
        if suf == 'R':
            shackle_pos = p_el.lerp(p_wr, 0.78)
            shackle_rot = Euler((0.25, -0.22, 0.0))
            builder.add_chain_link(shackle_pos, shackle_rot, 0.150, 0.150, 0.032, 'chain', w_fa)

            w_wc = {'WristChain.R': 1.0}
            c_start = shackle_pos + Vector((-0.05, -0.04, -0.11))
            for li in range(6):
                lp = c_start + Vector((-li * 0.012, -li * 0.008, -li * 0.092))
                l_rot = Euler((0.0, 0.0, (math.pi * 0.5) if li % 2 else 0.0))
                builder.add_chain_link(lp, l_rot, 0.040, 0.058, 0.015, 'chain', w_wc)

    # -------------------------------------------------------------------------
    # E. THICK MUSCULAR BEAST LEGS & SEAMLESS ANKLE-TO-CLAWED FEET (Z: 1.48 -> 0.00)
    # -------------------------------------------------------------------------
    leg_joints = {}
    for side, suf in ((-1, 'R'), (1, 'L')):
        p_hip = Vector((side * 0.31, 0.05, 1.48))
        p_knee = Vector((side * 0.44, -0.14, 0.86))
        p_ank = Vector((side * 0.48, 0.03, 0.20))
        p_foot = Vector((side * 0.50, -0.18, 0.07))
        leg_joints[suf] = (p_hip, p_knee, p_ank, p_foot)

        w_hip = {'Pelvis': 0.35, f'Thigh.{suf}': 0.65}
        w_th = {f'Thigh.{suf}': 1.0}
        w_kn = {f'Thigh.{suf}': 0.5, f'Shin.{suf}': 0.5}
        w_sh = {f'Shin.{suf}': 1.0}
        w_ak = {f'Shin.{suf}': 0.45, f'Foot.{suf}': 0.55}
        w_ft = {f'Foot.{suf}': 1.0}

        # Seamless continuous loft all the way from hip -> calf -> ankle -> foot arch -> toe ridge!
        leg_pts = [
            p_hip + Vector((-side * 0.05, 0.0, 0.06)),
            p_hip,
            p_hip.lerp(p_knee, 0.52) + Vector((side * 0.03, -0.03, 0.0)),
            p_knee,
            p_knee.lerp(p_ank, 0.45) + Vector((side * 0.02, 0.05, 0.0)),
            p_ank + Vector((0.0, 0.01, 0.08)),
            Vector((side * 0.49, 0.04, 0.115)),  # smooth heel curve
            Vector((side * 0.50, -0.12, 0.088)), # mid-foot arch
            Vector((side * 0.50, -0.29, 0.062)), # wide forefoot pad
        ]
        leg_radii = [
            (0.24, 0.24),
            (0.26, 0.26),
            (0.23, 0.24),
            (0.18, 0.19),
            (0.19, 0.20),
            (0.13, 0.14),
            (0.135, 0.115),
            (0.165, 0.085),
            (0.185, 0.060),
        ]
        leg_weights = [w_hip, w_th, w_th, w_kn, w_sh, w_sh, w_ak, w_ft, w_ft]
        builder.add_profile_tube(leg_pts, leg_radii, 8, 'fur_main', leg_weights, shade_fn=fur_body_shade)

        # Shaggy thigh & calf fur tufts
        for k in range(3):
            tb = p_hip.lerp(p_knee, 0.24 + k * 0.28) + Vector((side * 0.19, 0.0, 0.0))
            builder.add_spike(tb, tb + Vector((side * 0.15, 0.06, -0.18)), 0.062, 0.046, 4, 'fur_light', w_th)
        for k in range(2):
            cb = p_knee.lerp(p_ank, 0.28 + k * 0.30) + Vector((side * 0.11, 0.15, 0.0))
            builder.add_spike(cb, cb + Vector((side * 0.08, 0.14, -0.15)), 0.050, 0.040, 4, 'fur_main', w_sh)

        # 4 Splayed Clawed Beast Toes gripping Z = 0.0
        for tx_off in (-0.125, -0.042, 0.042, 0.125):
            t_base = Vector((side * 0.50 + tx_off, -0.28, 0.056))
            t_mid = Vector((side * 0.50 + tx_off * 1.35, -0.43, 0.042))
            t_tip = Vector((side * 0.50 + tx_off * 1.55, -0.55, 0.008))
            builder.add_profile_tube(
                [t_base, t_mid], [(0.040, 0.036), (0.030, 0.028)], 5, 'fur_light', [w_ft] * 2
            )
            builder.add_spike(t_mid, t_tip, 0.026, 0.024, 4, 'claw', w_ft)

    # -------------------------------------------------------------------------
    # F. DRAPED CRIMSON SHOULDER MANTLE (COVERS DELTOIDS!), CONTINUOUS SNOWY FUR TRIM,
    #    NATURAL FLOWING SHREDDED CAPE & TATTERED LOINCLOTH
    # -------------------------------------------------------------------------
    # 1. Shoulder Mantle sweeping OVER the broad monster shoulders (X out to +-0.90!)
    n_mantle = 18
    mantle_levels = [
        # (z, rx, ry, y_shift, open_front_gap)
        (2.86, 0.38, 0.36, -0.15, 0.22),  # neck collar base
        (2.80, 0.68, 0.48, -0.11, 0.32),  # drapes OVER top of shoulders!
        (2.62, 0.90, 0.54, -0.07, 0.44),  # covers deltoid caps cleanly!
        (2.34, 0.88, 0.52, -0.04, 0.56),  # hangs down upper biceps & chest!
    ]

    mantle_rows = []
    mantle_hem_pts = []
    for l_i, (mz, mrx, mry, my_s, gap) in enumerate(mantle_levels):
        row = []
        start_ang = -math.pi * 0.5 + gap
        end_ang = math.pi * 1.5 - gap
        for s in range(n_mantle):
            t = s / (n_mantle - 1)
            ang = start_ang + (end_ang - start_ang) * t
            ca, sa = math.cos(ang), math.sin(ang)
            # Lift slightly over outer shoulders so arms move freely underneath without poking out!
            shoulder_cap_lift = (abs(ca) ** 2) * (0.08 if l_i == 2 else 0.14 if l_i == 3 else 0.0)
            fold_r = 1.0 + math.sin(s * 2.6) * 0.035
            pt = Vector((ca * mrx * fold_r, my_s + sa * mry * fold_r, mz + shoulder_cap_lift))
            v = builder.bm.verts.new(pt)
            if abs(ca) > 0.60 and l_i >= 1:
                suf = 'L' if ca > 0 else 'R'
                builder.assign_weights([v], {'Chest': 0.55, f'Shoulder.{suf}': 0.45})
            else:
                builder.assign_weights([v], {'Chest': 1.0})
            row.append(v)
            if l_i == len(mantle_levels) - 1:
                mantle_hem_pts.append((pt, ca))
        mantle_rows.append(row)

    mantle_faces = []
    for r in range(len(mantle_rows) - 1):
        for s in range(n_mantle - 1):
            try:
                mantle_faces.append(builder.bm.faces.new((
                    mantle_rows[r][s], mantle_rows[r][s + 1],
                    mantle_rows[r + 1][s + 1], mantle_rows[r + 1][s]
                )))
            except ValueError:
                pass
    builder.bm.normal_update()
    bmesh.ops.recalc_face_normals(builder.bm, faces=mantle_faces)
    builder._set_face_props(mantle_faces, 'cloak_red', shade_fn=cloak_shade)

    # 2. Thick Fluffy Snow-White Fur Collar + CONTINUOUS Fur Trim Band along entire Mantle Hem!
    n_collar = 15
    collar_pts = []
    for s in range(n_collar):
        t = s / (n_collar - 1)
        ang = (-math.pi * 0.5 + 0.24) + (math.pi * 2.0 - 0.48) * t
        ca, sa = math.cos(ang), math.sin(ang)
        cz = 2.88 + (0.09 if sa > 0.1 else -0.05) + math.sin(s * 3.1) * 0.025
        collar_pts.append(Vector((ca * 0.45, -0.14 + sa * 0.40, cz)))
    builder.add_profile_tube(
        collar_pts,
        [(0.095 + 0.024 * math.sin(i * 1.9), 0.115 + 0.02 * (i % 2)) for i in range(n_collar)],
        6, 'cloak_trim', [{'Chest': 0.85, 'Neck': 0.15}] * n_collar
    )

    # Continuous jagged snowy fur trim rim tracing the entire bottom hem of the crimson mantle!
    hem_spine = [p + Vector((0.0, 0.0, -0.015)) for p, _ in mantle_hem_pts]
    hem_radii = [
        (0.068 + 0.022 * ((i % 2) * 0.9), 0.058 + 0.018 * math.sin(i * 1.7))
        for i in range(len(hem_spine))
    ]
    hem_weights = []
    for _, ca in mantle_hem_pts:
        if abs(ca) > 0.60:
            suf = 'L' if ca > 0 else 'R'
            hem_weights.append({'Chest': 0.55, f'Shoulder.{suf}': 0.45})
        else:
            hem_weights.append({'Chest': 1.0})
    builder.add_profile_tube(hem_spine, hem_radii, 6, 'cloak_trim', hem_weights)

    # 3. Naturally Draped Long Shredded Crimson Cape (clears hunched upper back cleanly!)
    n_cape_cols = 11
    cape_rows_spec = [
        # (z, y, half_width, weights)
        (2.64, 0.44, 0.62, {'Chest': 0.72, 'CapeUpper': 0.28}),
        (2.12, 0.52, 0.72, {'CapeUpper': 0.85, 'CapeMid': 0.15}),
        (1.54, 0.60, 0.84, {'CapeMid': 0.90, 'CapeLower': 0.10}),
        (0.96, 0.68, 0.95, {'CapeMid': 0.25, 'CapeLower': 0.75}),
        (0.42, 0.76, 1.06, {'CapeLower': 1.0}),
    ]
    cape_verts = []
    for r_i, (cz, cy, hw_c, cw) in enumerate(cape_rows_spec):
        row = []
        for c in range(n_cape_cols):
            u = (c / (n_cape_cols - 1)) * 2.0 - 1.0
            x = u * hw_c
            pleat = math.sin(u * math.pi * 3.5) * (0.04 + r_i * 0.025)
            curve_y = cy - (u * u) * (0.16 + r_i * 0.04) + pleat
            rag_z = 0.0
            if r_i == len(cape_rows_spec) - 1:
                rag_pattern = [-0.22, 0.18, -0.30, 0.14, -0.24, 0.20, -0.32, 0.12, -0.26, 0.16, -0.18]
                rag_z = rag_pattern[c]
            v = builder.bm.verts.new(Vector((x, curve_y, cz + rag_z)))
            builder.assign_weights([v], cw)
            row.append(v)
        cape_verts.append(row)

    cape_faces = []
    for r in range(len(cape_verts) - 1):
        for c in range(n_cape_cols - 1):
            try:
                cape_faces.append(builder.bm.faces.new((
                    cape_verts[r][c], cape_verts[r][c + 1],
                    cape_verts[r + 1][c + 1], cape_verts[r + 1][c]
                )))
            except ValueError:
                pass
    builder.bm.normal_update()
    bmesh.ops.recalc_face_normals(builder.bm, faces=cape_faces)
    builder._set_face_props(cape_faces, 'cloak_red', shade_fn=cloak_shade)

    # 4. Ragged Crimson Loincloth & Dark Belt
    w_pelv = {'Pelvis': 1.0}
    belt_pts = [
        Vector((math.cos(2 * math.pi * (s % 12) / 12) * 0.39, 0.04 + math.sin(2 * math.pi * (s % 12) / 12) * 0.32, 1.66))
        for s in range(13)
    ]
    builder.add_profile_tube(belt_pts, [(0.040, 0.040)] * len(belt_pts), 5, 'thorn', [w_pelv] * len(belt_pts))

    loin_rows = [
        [Vector((x, -0.27 + abs(x) * 0.18, 1.65)) for x in (-0.29, -0.145, 0.0, 0.145, 0.29)],
        [Vector((x, -0.31 + abs(x) * 0.16, 1.32)) for x in (-0.31, -0.155, 0.0, 0.155, 0.31)],
        [
            Vector((-0.28, -0.25, 1.03)),
            Vector((-0.13, -0.32, 0.87)),
            Vector((0.02,  -0.30, 1.05)),
            Vector((0.17,  -0.33, 0.85)),
            Vector((0.28,  -0.24, 1.06)),
        ],
    ]
    l_vrows = []
    for row in loin_rows:
        vr = [builder.bm.verts.new(p) for p in row]
        builder.assign_weights(vr, w_pelv)
        l_vrows.append(vr)
    l_faces = []
    for r in range(2):
        for c in range(4):
            l_faces.append(builder.bm.faces.new((l_vrows[r][c], l_vrows[r][c + 1], l_vrows[r + 1][c + 1], l_vrows[r + 1][c])))
    builder.bm.normal_update()
    bmesh.ops.recalc_face_normals(builder.bm, faces=l_faces)
    builder._set_face_props(l_faces, 'cloak_red', shade_fn=cloak_shade)

    # -------------------------------------------------------------------------
    # G. HEAVY IRON CHEST CHAINS & 3 CLEANLY SPACED BRONZE BELLS (ZERO CLIPPING!)
    # -------------------------------------------------------------------------
    w_ch = {'Chest': 1.0}
    n_chest_links = 11
    for i in range(n_chest_links):
        t = i / (n_chest_links - 1)
        x = -0.44 + t * 0.88
        sag = math.sin(t * math.pi) * 0.22
        y = -0.46 - math.sin(t * math.pi) * 0.10
        z = 2.62 - sag
        rot_y = (t - 0.5) * 0.78
        rot_x = (math.pi * 0.5) if i % 2 else 0.0
        builder.add_chain_link(
            Vector((x, y, z)), Euler((rot_x, rot_y, 0.0)), 0.044, 0.032, 0.014, 'chain', w_ch
        )

    # 3 Distinct Well-Spaced Bronze Bells matching the painting's exact triangle rhythm!
    bell_configs = [
        # (bone_name, anchor_top, drop_len, bell_scale, tilt_euler)
        ('BellR', Vector((-0.36, -0.49, 2.52)), 0.44, 0.68, Euler((0.10, -0.10, 0.0))),  # viewer left
        ('BellC', Vector((0.00,  -0.55, 2.40)), 0.18, 0.56, Euler((0.06, 0.02, 0.0))),   # center chest
        ('BellL', Vector((0.28,  -0.51, 2.52)), 0.48, 0.88, Euler((0.12, 0.10, 0.0))),   # viewer right (hero bell!)
    ]
    bell_anchors = {}
    for bname, anchor, drop, bscale, btilt in bell_configs:
        bell_anchors[bname] = anchor
        w_b = {bname: 1.0}
        n_drop = max(2, int(drop / 0.085))
        for li in range(n_drop):
            frac = (li + 0.5) / n_drop
            lp = anchor + Vector((0.0, -0.02 * frac, -drop * frac))
            builder.add_chain_link(
                lp, Euler((0.0, 0.0, math.pi * 0.5 if li % 2 else 0.0)),
                0.028, 0.044, 0.012, 'chain', w_b
            )
        bell_top = anchor + Vector((0.0, -0.03, -drop - 0.02))
        builder.add_bell(bell_top, bscale, btilt, bname)

    return {
        'arm_joints': arm_joints,
        'leg_joints': leg_joints,
        'bell_anchors': bell_anchors,
        'head_c': head_c,
    }


# =============================================================================
# 4. GAME-READY ARMATURE (SKELETON)
# =============================================================================

def create_armature_and_bind(mesh_obj, joints):
    arm_data = bpy.data.armatures.new("GreenMonsterRig")
    arm_obj = bpy.data.objects.new("GreenMonster_Armature", arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')

    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent=None, connect=False):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent is not None:
            b.parent = eb[parent]
            b.use_connect = connect
        return b

    add_bone('Root', (0, 0, 0.0), (0, 0, 0.45))
    add_bone('Pelvis', (0, 0.05, 1.48), (0, 0.03, 1.80), 'Root')
    add_bone('Spine', (0, 0.03, 1.80), (0, -0.04, 2.22), 'Pelvis', connect=True)
    add_bone('Chest', (0, -0.04, 2.22), (0, -0.18, 2.78), 'Spine', connect=True)
    add_bone('Neck', (0, -0.18, 2.78), (0, -0.26, 2.94), 'Chest', connect=True)
    add_bone('Head', (0, -0.26, 2.94), (0, -0.35, 3.44), 'Neck', connect=True)
    add_bone('Jaw', (0, -0.28, 2.96), (0, -0.47, 2.82), 'Head')

    add_bone('CapeUpper', (0, 0.34, 2.64), (0, 0.44, 2.08), 'Chest')
    add_bone('CapeMid', (0, 0.44, 2.08), (0, 0.56, 1.38), 'CapeUpper', connect=True)
    add_bone('CapeLower', (0, 0.56, 1.38), (0, 0.72, 0.48), 'CapeMid', connect=True)

    for bname, anchor in joints['bell_anchors'].items():
        add_bone(bname, anchor, anchor + Vector((0, -0.03, -0.55)), 'Chest')

    for suf in ('L', 'R'):
        side = 1 if suf == 'L' else -1
        p_sh, p_el, p_wr, p_hd = joints['arm_joints'][suf]
        add_bone(f'Shoulder.{suf}', (side * 0.25, -0.08, 2.54), p_sh, 'Chest')
        add_bone(f'UpperArm.{suf}', p_sh, p_el, f'Shoulder.{suf}', connect=True)
        add_bone(f'Forearm.{suf}', p_el, p_wr, f'UpperArm.{suf}', connect=True)
        add_bone(f'Hand.{suf}', p_wr, p_hd + Vector((0, -0.04, -0.22)), f'Forearm.{suf}', connect=True)

        if suf == 'R':
            wc_head = p_el.lerp(p_wr, 0.78) + Vector((-0.05, -0.04, -0.08))
            add_bone('WristChain.R', wc_head, wc_head + Vector((-0.06, -0.03, -0.55)), 'Forearm.R')

    for suf in ('L', 'R'):
        p_hip, p_knee, p_ank, p_foot = joints['leg_joints'][suf]
        add_bone(f'Thigh.{suf}', p_hip, p_knee, 'Pelvis')
        add_bone(f'Shin.{suf}', p_knee, p_ank, f'Thigh.{suf}', connect=True)
        add_bone(f'Foot.{suf}', p_ank, p_foot + Vector((0, -0.22, -0.02)), f'Shin.{suf}', connect=True)

    bpy.ops.object.mode_set(mode='OBJECT')

    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new(name="Armature", type='ARMATURE')
    mod.object = arm_obj
    return arm_obj


# =============================================================================
# 5. GAME-READY ANIMATIONS (Idle, Walk, Attack, Roar, Death)
# =============================================================================

def clear_pose(arm_obj):
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = 'XYZ'
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def key_all_bones(arm_obj, frame):
    for pb in arm_obj.pose.bones:
        pb.keyframe_insert(data_path='rotation_euler', frame=frame)
        if pb.name in ('Root', 'Pelvis'):
            pb.keyframe_insert(data_path='location', frame=frame)


def set_bone(arm_obj, name, rot_deg=(0, 0, 0), loc=None):
    pb = arm_obj.pose.bones.get(name)
    if pb is None:
        return
    pb.rotation_mode = 'XYZ'
    pb.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    if loc is not None:
        pb.location = Vector(loc)


def apply_base_menacing_stance(arm_obj, breath=0.0):
    """Iconic hunched Grinch-Krampus pose: right fist raised forward-outward, left long claw hanging low!"""
    set_bone(arm_obj, 'Pelvis', (6 + breath * 1.5, 0, 0), (0, 0, -0.08 - breath * 0.03))
    set_bone(arm_obj, 'Spine', (9 + breath * 2.5, 0, 0))
    set_bone(arm_obj, 'Chest', (9 + breath * 3.0, 0, 0))
    set_bone(arm_obj, 'Neck', (-11 - breath * 2.0, 0, 0))
    set_bone(arm_obj, 'Head', (-8 - breath * 2.5, 0, 0))
    set_bone(arm_obj, 'Jaw', (6 + breath * 5.0, 0, 0))

    # Right Arm (.R): held OUTWARD & FORWARD in a powerful raised menace (leaves chest & bells 100% clear!)
    set_bone(arm_obj, 'Shoulder.R', (0, 0, -4))
    set_bone(arm_obj, 'UpperArm.R', (-36 - breath * 4, -12, 12))
    set_bone(arm_obj, 'Forearm.R', (-52 - breath * 3, 4, -10))
    set_bone(arm_obj, 'Hand.R', (-10, 0, 8))

    # Left Arm (.L): hanging menacingly low & wide with splayed claws!
    set_bone(arm_obj, 'Shoulder.L', (3, 0, 4))
    set_bone(arm_obj, 'UpperArm.L', (-18 + breath * 3, 6, -10))
    set_bone(arm_obj, 'Forearm.L', (-20 + breath * 2, 0, 6))
    set_bone(arm_obj, 'Hand.L', (8, 0, -4))

    # Wide bent beast stance
    set_bone(arm_obj, 'Thigh.L', (-12, 0, -5))
    set_bone(arm_obj, 'Shin.L', (18, 0, 0))
    set_bone(arm_obj, 'Foot.L', (-6, 0, 0))
    set_bone(arm_obj, 'Thigh.R', (-12, 0, 5))
    set_bone(arm_obj, 'Shin.R', (18, 0, 0))
    set_bone(arm_obj, 'Foot.R', (-6, 0, 0))

    # Cape hangs naturally downward with gentle wind sway
    set_bone(arm_obj, 'CapeUpper', (-6 + breath * 2, 0, 0))
    set_bone(arm_obj, 'CapeMid', (4 + breath * 4, 0, 0))
    set_bone(arm_obj, 'CapeLower', (6 + breath * 5, 0, 0))
    set_bone(arm_obj, 'BellL', (breath * 5, 0, breath * 4))
    set_bone(arm_obj, 'BellC', (-breath * 4, 0, -breath * 3))
    set_bone(arm_obj, 'BellR', (breath * 5, 0, -breath * 4))
    set_bone(arm_obj, 'WristChain.R', (36 + breath * 6, 0, breath * 5))


def build_action_to_nla(arm_obj, clip_name, n_frames, pose_fn):
    action = bpy.data.actions.new(name=clip_name)
    if arm_obj.animation_data is None:
        arm_obj.animation_data_create()
    arm_obj.animation_data.action = action
    clear_pose(arm_obj)

    for f in range(0, n_frames + 1, 2):
        t = f / float(n_frames)
        clear_pose(arm_obj)
        pose_fn(arm_obj, t)
        key_all_bones(arm_obj, f + 1)

    if n_frames % 2 != 0:
        clear_pose(arm_obj)
        pose_fn(arm_obj, 1.0)
        key_all_bones(arm_obj, n_frames + 1)

    track = arm_obj.animation_data.nla_tracks.new()
    track.name = clip_name
    strip = track.strips.new(clip_name, 1, action)
    strip.action_frame_start = 1
    strip.action_frame_end = n_frames + 1
    arm_obj.animation_data.action = None


def build_all_animations(arm_obj):
    # 1. Idle (2.4s = 72f)
    def anim_idle(arm, t):
        s = math.sin(t * 2.0 * math.pi)
        c = math.cos(t * 2.0 * math.pi)
        apply_base_menacing_stance(arm, breath=s)
        set_bone(arm, 'Head', (-8 - s * 3.0, c * 4.0, s * 6.0))
        set_bone(arm, 'Jaw', (8 + (s * 0.5 + 0.5) * 10.0, 0, 0))
        set_bone(arm, 'CapeMid', (4 + s * 6, c * 4, 0))
        set_bone(arm, 'CapeLower', (6 + c * 9, -s * 5, 0))
        set_bone(arm, 'BellL', (s * 6, 0, c * 5))
        set_bone(arm, 'BellC', (c * 5, 0, -s * 4))
        set_bone(arm, 'BellR', (-s * 6, 0, c * 6))

    build_action_to_nla(arm_obj, "Idle", 72, anim_idle)

    # 2. Walk (1.2s = 36f)
    def anim_walk(arm, t):
        ang = t * 2.0 * math.pi
        s = math.sin(ang)
        c = math.cos(ang)
        bob = abs(s)

        set_bone(arm, 'Pelvis', (10, s * 5, s * 7), (0, 0, -0.10 + bob * 0.08))
        set_bone(arm, 'Spine', (11 + bob * 3, -s * 4, -s * 8))
        set_bone(arm, 'Chest', (11, -s * 5, -s * 10))
        set_bone(arm, 'Neck', (-13, 0, s * 5))
        set_bone(arm, 'Head', (-9, s * 3, s * 6))
        set_bone(arm, 'Jaw', (12 + bob * 8, 0, 0))

        l_hip = -10 + s * 28
        l_kn = 22 + max(0.0, -c) * 28
        r_hip = -10 - s * 28
        r_kn = 22 + max(0.0, c) * 28

        set_bone(arm, 'Thigh.L', (l_hip, 0, -5))
        set_bone(arm, 'Shin.L', (l_kn, 0, 0))
        set_bone(arm, 'Foot.L', (-(l_hip + l_kn) * 0.45, 0, 0))
        set_bone(arm, 'Thigh.R', (r_hip, 0, 5))
        set_bone(arm, 'Shin.R', (r_kn, 0, 0))
        set_bone(arm, 'Foot.R', (-(r_hip + r_kn) * 0.45, 0, 0))

        set_bone(arm, 'UpperArm.R', (-28 + s * 24, -6, -10))
        set_bone(arm, 'Forearm.R', (-40 - s * 10, 4, 6))
        set_bone(arm, 'UpperArm.L', (-18 - s * 26, 4, 10))
        set_bone(arm, 'Forearm.L', (-24 + s * 12, 0, -4))

        set_bone(arm, 'CapeUpper', (6 + bob * 6, 0, -s * 6))
        set_bone(arm, 'CapeMid', (12 + c * 8, 0, -s * 9))
        set_bone(arm, 'CapeLower', (14 - s * 10, 0, c * 10))
        set_bone(arm, 'BellL', (10 + s * 14, 0, c * 14))
        set_bone(arm, 'BellC', (8 - s * 12, 0, -c * 10))
        set_bone(arm, 'BellR', (10 + c * 16, 0, s * 14))
        set_bone(arm, 'WristChain.R', (32 + s * 22, 0, c * 18))

    build_action_to_nla(arm_obj, "Walk", 36, anim_walk)

    # 3. Attack (1.1s = 34f)
    def anim_attack(arm, t):
        apply_base_menacing_stance(arm, breath=0.0)
        if t < 0.36:
            k = math.sin((t / 0.36) * math.pi * 0.5)
            set_bone(arm, 'Pelvis', (4 - k * 10, 0, -k * 16), (0, 0, -0.06 + k * 0.08))
            set_bone(arm, 'Spine', (6 - k * 16, 0, -k * 18))
            set_bone(arm, 'Chest', (4 - k * 16, 0, -k * 22))
            set_bone(arm, 'Head', (-12 - k * 12, 0, k * 20))
            set_bone(arm, 'Jaw', (8 + k * 36, 0, 0))
            set_bone(arm, 'UpperArm.R', (-34 - k * 84, -8 - k * 18, -14 - k * 24))
            set_bone(arm, 'Forearm.R', (-46 - k * 20, 6, 8))
            set_bone(arm, 'UpperArm.L', (-16 + k * 22, 4, 8 + k * 18))
            set_bone(arm, 'CapeUpper', (-6 - k * 12, 0, k * 14))
            set_bone(arm, 'CapeMid', (4 - k * 10, 0, k * 18))
            set_bone(arm, 'BellL', (-k * 18, 0, -k * 16))
            set_bone(arm, 'BellR', (-k * 20, 0, -k * 18))
            set_bone(arm, 'WristChain.R', (36 - k * 42, 0, -k * 24))
        elif t < 0.62:
            k = (t - 0.36) / 0.26
            e = 1.0 - (1.0 - k) ** 3
            set_bone(arm, 'Pelvis', (-6 + e * 24, 0, -16 + e * 44), (0, -e * 0.22, 0.02 - e * 0.16))
            set_bone(arm, 'Spine', (-10 + e * 38, 0, -18 + e * 52))
            set_bone(arm, 'Chest', (-12 + e * 42, 0, -22 + e * 58))
            set_bone(arm, 'Head', (-24 + e * 22, 0, 20 - e * 46))
            set_bone(arm, 'Jaw', (44 - e * 14, 0, 0))
            set_bone(arm, 'UpperArm.R', (-118 + e * 102, -26 + e * 62, -38 + e * 68))
            set_bone(arm, 'Forearm.R', (-66 + e * 38, 6, 8 - e * 22))
            set_bone(arm, 'UpperArm.L', (6 - e * 34, 4, 26 - e * 16))
            set_bone(arm, 'CapeUpper', (-18 + e * 42, 0, 14 - e * 36))
            set_bone(arm, 'CapeMid', (-6 + e * 38, 0, 18 - e * 42))
            set_bone(arm, 'CapeLower', (6 + e * 36, 0, -e * 38))
            set_bone(arm, 'BellL', (-18 + e * 46, 0, -16 + e * 42))
            set_bone(arm, 'BellC', (e * 34, 0, e * 30))
            set_bone(arm, 'BellR', (-20 + e * 50, 0, -18 + e * 46))
            set_bone(arm, 'WristChain.R', (-6 + e * 72, 0, -24 + e * 60))
        else:
            k = (t - 0.62) / 0.38
            e = 1.0 - (1.0 - k) ** 2
            set_bone(arm, 'Pelvis', (18 - e * 12, 0, 28 - e * 28), (0, -0.22 * (1 - e), -0.14 + e * 0.06))
            set_bone(arm, 'Spine', (28 - e * 19, 0, 34 - e * 34))
            set_bone(arm, 'Chest', (30 - e * 21, 0, 36 - e * 36))
            set_bone(arm, 'Head', (-2 - e * 6, 0, -26 + e * 26))
            set_bone(arm, 'Jaw', (30 - e * 24, 0, 0))
            set_bone(arm, 'UpperArm.R', (-16 - e * 18, 36 - e * 44, 30 - e * 44))
            set_bone(arm, 'Forearm.R', (-28 - e * 18, 6, -14 + e * 22))
            set_bone(arm, 'UpperArm.L', (-28 + e * 12, 4, 10 - e * 2))
            set_bone(arm, 'CapeUpper', (24 - e * 30, 0, -22 + e * 22))
            set_bone(arm, 'CapeMid', (32 - e * 28, 0, -24 + e * 24))
            set_bone(arm, 'CapeLower', (42 - e * 36, 0, -38 + e * 38))
            set_bone(arm, 'BellL', (28 - e * 28, 0, 26 - e * 26))
            set_bone(arm, 'BellC', (34 - e * 34, 0, 30 - e * 30))
            set_bone(arm, 'BellR', (30 - e * 30, 0, 28 - e * 28))
            set_bone(arm, 'WristChain.R', (66 - e * 30, 0, 36 - e * 36))

    build_action_to_nla(arm_obj, "Attack", 34, anim_attack)

    # 4. Roar (1.3s = 40f)
    def anim_roar(arm, t):
        apply_base_menacing_stance(arm, breath=0.0)
        p = math.sin(t * math.pi)
        tremor = math.sin(t * 28.0) * p * 3.5
        set_bone(arm, 'Pelvis', (6 - p * 12, 0, 0), (0, 0, -0.08 + p * 0.10))
        set_bone(arm, 'Spine', (9 - p * 22, 0, 0))
        set_bone(arm, 'Chest', (9 - p * 24, 0, 0))
        set_bone(arm, 'Neck', (-11 - p * 14, 0, 0))
        set_bone(arm, 'Head', (-8 - p * 24, tremor, tremor * 0.8))
        set_bone(arm, 'Jaw', (6 + p * 46, 0, 0))

        set_bone(arm, 'UpperArm.R', (-34 - p * 38, -8 - p * 18, -14 - p * 30))
        set_bone(arm, 'Forearm.R', (-46 - p * 16, 6, 8 + p * 14))
        set_bone(arm, 'UpperArm.L', (-16 - p * 46, 4 + p * 18, 8 + p * 34))
        set_bone(arm, 'Forearm.L', (-18 - p * 34, 0, -4 - p * 14))

        set_bone(arm, 'CapeUpper', (-6 + p * 24, 0, 0))
        set_bone(arm, 'CapeMid', (4 + p * 32, 0, 0))
        set_bone(arm, 'CapeLower', (6 + p * 36, 0, 0))
        set_bone(arm, 'BellL', (-p * 22, 0, tremor * 3))
        set_bone(arm, 'BellC', (-p * 18, 0, -tremor * 2.5))
        set_bone(arm, 'BellR', (-p * 24, 0, tremor * 3.2))
        set_bone(arm, 'WristChain.R', (36 + p * 34, 0, tremor * 4))

    build_action_to_nla(arm_obj, "Roar", 40, anim_roar)

    # 5. Death (1.35s = 40f)
    def anim_death(arm, t):
        apply_base_menacing_stance(arm, breath=0.0)
        if t < 0.35:
            k = t / 0.35
            set_bone(arm, 'Pelvis', (6 - k * 14, k * 8, k * 10), (0, k * 0.15, -0.08 - k * 0.25))
            set_bone(arm, 'Spine', (9 - k * 18, 0, k * 12))
            set_bone(arm, 'Chest', (9 - k * 16, 0, k * 14))
            set_bone(arm, 'Head', (-8 - k * 18, k * 12, -k * 10))
            set_bone(arm, 'Jaw', (6 + k * 34, 0, 0))
            set_bone(arm, 'Thigh.L', (-12 - k * 25, 0, -5))
            set_bone(arm, 'Shin.L', (18 + k * 45, 0, 0))
            set_bone(arm, 'Thigh.R', (-12 - k * 22, 0, 5))
            set_bone(arm, 'Shin.R', (18 + k * 42, 0, 0))
        else:
            k = (t - 0.35) / 0.65
            e = 1.0 - (1.0 - k) ** 3
            set_bone(arm, 'Pelvis', (-8 + e * 88, 8 - e * 6, 10), (0, 0.15 - e * 0.45, -0.33 - e * 0.92))
            set_bone(arm, 'Spine', (-9 + e * 24, 0, 12))
            set_bone(arm, 'Chest', (-7 + e * 18, 0, 14))
            set_bone(arm, 'Head', (-26 + e * 38, 12 + e * 18, -10))
            set_bone(arm, 'Jaw', (40 - e * 16, 0, 0))
            set_bone(arm, 'UpperArm.R', (-34 - e * 35, -8, -14 - e * 26))
            set_bone(arm, 'Forearm.R', (-46 + e * 32, 6, 8))
            set_bone(arm, 'UpperArm.L', (-16 - e * 42, 4, 8 + e * 24))
            set_bone(arm, 'Forearm.L', (-18 + e * 16, 0, -4))
            set_bone(arm, 'Thigh.L', (-37 + e * 25, 0, -8))
            set_bone(arm, 'Shin.L', (63 - e * 40, 0, 0))
            set_bone(arm, 'Thigh.R', (-34 + e * 20, 0, 8))
            set_bone(arm, 'Shin.R', (60 - e * 35, 0, 0))
            set_bone(arm, 'CapeUpper', (-6 - e * 22, 0, 0))
            set_bone(arm, 'CapeMid', (4 - e * 26, 0, 0))
            set_bone(arm, 'CapeLower', (6 - e * 18, 0, 0))

    build_action_to_nla(arm_obj, "Death", 40, anim_death)

    clear_pose(arm_obj)
    apply_base_menacing_stance(arm_obj, breath=0.0)


# =============================================================================
# 6. EXPORT GLB + RENDER TURNAROUND PREVIEW SHEETS
# =============================================================================

def export_glb(arm_obj, mesh_obj):
    clear_pose(arm_obj)
    bpy.context.view_layer.update()

    bpy.ops.object.select_all(action='DESELECT')
    arm_obj.select_set(True)
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_materials='EXPORT',
        export_vertex_color='MATERIAL',
        export_normals=True,
        export_skins=True,
        export_animations=True,
        export_animation_mode='NLA_TRACKS',
        export_nla_strips=True,
        export_bake_animation=True,
        export_optimize_animation_size=True,
        export_rest_position_armature=True,
    )


def render_previews(arm_obj):
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = 800
    scene.render.resolution_y = 800
    scene.render.image_settings.file_format = 'PNG'

    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = (0.78, 0.83, 0.89, 1.0)
    bg.inputs['Strength'].default_value = 0.85

    bpy.ops.mesh.primitive_plane_add(size=16, location=(0, 0, 0))
    ground = bpy.context.active_object
    gmat = create_material('GroundPreview', (0.82, 0.85, 0.88), roughness=0.92, use_vertex_color=False)
    ground.data.materials.append(gmat)

    key_d = bpy.data.lights.new("KeyLight", type='SUN')
    key_d.energy = 3.2
    key_o = bpy.data.objects.new("KeyLight", key_d)
    key_o.rotation_euler = Euler((math.radians(48), math.radians(15), math.radians(-35)))
    scene.collection.objects.link(key_o)

    rim_d = bpy.data.lights.new("RimLight", type='SUN')
    rim_d.energy = 1.6
    rim_d.color = (0.82, 0.90, 1.0)
    rim_o = bpy.data.objects.new("RimLight", rim_d)
    rim_o.rotation_euler = Euler((math.radians(55), 0, math.radians(145)))
    scene.collection.objects.link(rim_o)

    cam_d = bpy.data.cameras.new("PreviewCam")
    cam_d.lens = 45
    cam_o = bpy.data.objects.new("PreviewCam", cam_d)
    scene.collection.objects.link(cam_o)
    scene.camera = cam_o

    def aim_camera(loc, target):
        cam_o.location = Vector(loc)
        direction = Vector(target) - cam_o.location
        cam_o.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()

    clear_pose(arm_obj)
    apply_base_menacing_stance(arm_obj, breath=0.2)
    bpy.context.view_layer.update()

    shots = [
        ("01_front.png", (0.0, -6.2, 2.15), (0.0, 0.0, 1.95)),
        ("02_three_quarter.png", (-4.4, -4.6, 2.25), (0.0, 0.0, 1.92)),
        ("03_face_closeup.png", (-0.65, -2.15, 3.02), (0.0, -0.34, 3.00)),
        ("04_back_cape.png", (3.6, 4.9, 2.35), (0.0, 0.1, 1.85)),
    ]
    for fname, loc, tgt in shots:
        aim_camera(loc, tgt)
        scene.render.filepath = os.path.join(PREVIEW_DIR, fname)
        bpy.ops.render.render(write_still=True)


def main():
    reset_scene()
    mats = build_materials()
    builder = MonsterBuilder(mats)
    joints = build_monster_mesh(builder)

    bmesh.ops.triangulate(builder.bm, faces=builder.bm.faces[:])
    mesh_data = bpy.data.meshes.new("GreenMonsterMesh")
    builder.bm.to_mesh(mesh_data)
    builder.bm.free()

    mesh_obj = bpy.data.objects.new("GreenMonster", mesh_data)
    bpy.context.scene.collection.objects.link(mesh_obj)

    for mk in builder.mat_keys:
        mesh_obj.data.materials.append(mats[mk])

    for gname in builder.group_names:
        mesh_obj.vertex_groups.new(name=gname)

    arm_obj = create_armature_and_bind(mesh_obj, joints)
    build_all_animations(arm_obj)

    tri_count = len(mesh_data.polygons)
    vert_count = len(mesh_data.vertices)
    print(f"[GreenMonster v2] Built game-ready mesh: {vert_count} verts, {tri_count} tris, {len(arm_obj.data.bones)} bones")

    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
    print(f"[GreenMonster v2] Saved blend: {OUT_BLEND}")

    export_glb(arm_obj, mesh_obj)
    glb_kb = os.path.getsize(OUT_GLB) / 1024.0
    print(f"[GreenMonster v2] Exported GLB: {OUT_GLB} ({glb_kb:.1f} KB)")

    if "--no-preview" not in sys.argv:
        render_previews(arm_obj)
        print(f"[GreenMonster v2] Rendered previews in: {PREVIEW_DIR}")


if __name__ == "__main__":
    main()
