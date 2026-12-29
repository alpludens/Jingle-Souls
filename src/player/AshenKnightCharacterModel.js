import * as THREE from 'three';
import { SantaCharacterModel, SantaCapeCloth } from './SantaCharacterModel.js';
import { AshenClaymoreSword, createEstusFlaskMesh } from './AshenClaymoreSword.js';

function createWeatheredArmorTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Dark gunmetal forged iron base with subtle mottled ash patina
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0.0, '#464b54');
  grad.addColorStop(0.45, '#343840');
  grad.addColorStop(1.0, '#23262c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Hammered dimples & soot mottling
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 4.5;
    const bright = i % 3 === 0;
    ctx.fillStyle = bright ? 'rgba(175, 186, 200, 0.055)' : 'rgba(10, 11, 14, 0.11)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine steel battle scratches
  ctx.strokeStyle = 'rgba(206, 214, 224, 0.20)';
  ctx.lineWidth = 1.0;
  for (let i = 0; i < 48; i++) {
    const x0 = Math.random() * size;
    const y0 = Math.random() * size;
    const ang = (Math.random() - 0.5) * 1.4;
    const len = 10 + Math.random() * 34;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Subtle warm rust / ember soot smears
  for (let i = 0; i < 16; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 14 + Math.random() * 26;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0.0, 'rgba(92, 46, 24, 0.14)');
    g.addColorStop(1.0, 'rgba(92, 46, 24, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createChainmailTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#181a1f';
  ctx.fillRect(0, 0, size, size);

  const stepX = 10;
  const stepY = 8;
  for (let row = 0; row < size / stepY + 2; row++) {
    for (let col = 0; col < size / stepX + 2; col++) {
      const cx = col * stepX + (row % 2 === 0 ? 0 : stepX * 0.5);
      const cy = row * stepY;
      ctx.strokeStyle = 'rgba(130, 140, 152, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 4.1, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(210, 218, 228, 0.25)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(cx - 0.6, cy - 0.8, 3.6, -Math.PI * 0.85, -Math.PI * 0.15);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

// Procedural Dark Souls Soul of Cinder / Ashen Knight tattered cloak (RGBA cutout + smoldering ember emissiveMap)
function createAshenCapeTextures() {
  const w = 256;
  const h = 256;

  // Color + Alpha cutout canvas
  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const ctx = colCanvas.getContext('2d');

  // Emissive ember-edge canvas
  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const emCtx = emCanvas.getContext('2d');
  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, w, h);

  // Heavy weathered soot-crimson & charred charcoal wool cloak gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#1d1619');
  grad.addColorStop(0.22, '#3a151b');
  grad.addColorStop(0.58, '#2b1318');
  grad.addColorStop(0.80, '#1a1214');
  grad.addColorStop(1.0, '#0d090a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Vertical fabric drape folds & coarse woven linen streaks
  for (let x = 0; x < w; x += 2) {
    const u = x / w;
    const wave = Math.sin(u * Math.PI * 11) * 0.5 + 0.5;
    ctx.fillStyle = `rgba(190, 150, 140, ${0.012 + wave * 0.025})`;
    ctx.fillRect(x, 0, 2, h);
  }

  for (let i = 0; i < 1400; i++) {
    const gx = Math.random() * w;
    const gy = Math.random() * h;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(120, 108, 104, 0.055)' : 'rgba(6, 5, 7, 0.09)';
    ctx.fillRect(gx, gy, 2, 3);
  }

  // Faded oxidized tarnished-gold embroidery band (weathered & partially charred away)
  const trimY = Math.round(h * 0.72);
  ctx.fillStyle = 'rgba(138, 106, 58, 0.42)';
  ctx.fillRect(10, trimY, w - 20, 5);
  ctx.fillStyle = 'rgba(168, 134, 78, 0.34)';
  for (let x = 16; x < w - 16; x += 18) {
    if ((x * 7) % 11 === 0) continue; // Burnt gaps in embroidery
    ctx.beginPath();
    ctx.moveTo(x, trimY - 3);
    ctx.lineTo(x + 4, trimY + 2.5);
    ctx.lineTo(x, trimY + 8);
    ctx.lineTo(x - 4, trimY + 2.5);
    ctx.closePath();
    ctx.fill();
  }

  // Compute irregular jagged tattered bottom hem profile
  const hemY = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const u = x / (w - 1);
    const jag1 = Math.sin(u * Math.PI * 9.0) * 14.0;
    const jag2 = Math.sin(u * Math.PI * 23.0 + 1.1) * 9.0;
    const jag3 = Math.cos(u * Math.PI * 41.0 + 2.4) * 5.0;
    // Deeper triangular notch tears along the bottom
    const notch1 = Math.exp(-Math.pow((u - 0.24) * 18.0, 2)) * 34.0;
    const notch2 = Math.exp(-Math.pow((u - 0.62) * 16.0, 2)) * 42.0;
    const notch3 = Math.exp(-Math.pow((u - 0.83) * 22.0, 2)) * 26.0;
    const notch4 = Math.exp(-Math.pow((u - 0.44) * 26.0, 2)) * 22.0;
    hemY[x] = THREE.MathUtils.clamp(h - 14 - Math.abs(jag1 + jag2) * 0.55 - jag3 - notch1 - notch2 - notch3 - notch4, h * 0.68, h - 2);
  }

  // Charred dark border + subtle glowing orange-red Soul of Cinder embers tracing the burnt tattered hem!
  const imgData = ctx.getImageData(0, 0, w, h);
  const emData = emCtx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const e = emData.data;

  for (let x = 0; x < w; x++) {
    const cutY = hemY[x];
    // Slight ragged wear along left/right cape borders near bottom
    const edgeDist = Math.min(x, w - 1 - x);
    for (let y = 0; y < h; y++) {
      const idx = (y * w + x) * 4;
      const distAboveCut = cutY - y;

      if (distAboveCut < 0 || (y > h * 0.55 && edgeDist < 3 + Math.sin(y * 0.28) * 2.5)) {
        // Transparent tattered cutout
        d[idx + 3] = 0;
        continue;
      }

      // Charred ash darkening within 16px of burnt edge
      if (distAboveCut < 18) {
        const charMix = 1.0 - distAboveCut / 18;
        d[idx] = Math.round(d[idx] * (1 - charMix * 0.72));
        d[idx + 1] = Math.round(d[idx + 1] * (1 - charMix * 0.75));
        d[idx + 2] = Math.round(d[idx + 2] * (1 - charMix * 0.75));
      }

      // Smoldering ember filament right along the torn hem (pulsing organic intensity)
      if (distAboveCut < 8.5) {
        const emberNoise =
          0.5 +
          0.5 * Math.sin(x * 0.22 + y * 0.15) * Math.cos(x * 0.09 - y * 0.24);
        const edgeTight = 1.0 - distAboveCut / 8.5;
        const glow = Math.pow(edgeTight, 1.8) * (0.35 + 0.65 * emberNoise);
        if (glow > 0.18) {
          e[idx] = Math.min(255, Math.round(255 * glow));
          e[idx + 1] = Math.min(255, Math.round(112 * glow * glow));
          e[idx + 2] = Math.min(255, Math.round(24 * glow * glow));
          e[idx + 3] = 255;
        }
      }
    }
  }

  // Scattered glowing ash flecks drifting slightly up from the burnt hem
  for (let i = 0; i < 65; i++) {
    const fx = Math.floor(12 + Math.random() * (w - 24));
    const fy = Math.floor(hemY[fx] - 6 - Math.random() * 56);
    if (fy < 0 || fy >= h) continue;
    const idx = (fy * w + fx) * 4;
    if (d[idx + 3] < 128) continue;
    e[idx] = 255;
    e[idx + 1] = 138;
    e[idx + 2] = 36;
    e[idx + 3] = 255;
  }

  ctx.putImageData(imgData, 0, 0);
  emCtx.putImageData(emData, 0, 0);

  const colorTex = new THREE.CanvasTexture(colCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.needsUpdate = true;

  const emissiveTex = new THREE.CanvasTexture(emCanvas);
  emissiveTex.colorSpace = THREE.SRGBColorSpace;
  emissiveTex.needsUpdate = true;

  return { colorTex, emissiveTex };
}

export class AshenKnightCharacterModel extends SantaCharacterModel {
  constructor(scene, options = {}) {
    super(scene, options);
    this.root.name = 'AshenKnight';
    // Slightly taller, imposing Dark Souls armored knight presence
    this.root.scale.setScalar(1.035);
    // Angle upright Claymore ~48 deg so broad blade & gothic crossguard silhouette clearly from 3rd-person view
    this.carrySwordYawOffset = 0.84;
  }

  _initMaterials() {
    this.armorTex = createWeatheredArmorTexture();
    this.chainmailTex = createChainmailTexture();

    // Primary darkened weathered fluted steel plate (Soul of Cinder / Lothric Knight steel)
    this.matPlate = new THREE.MeshStandardMaterial({
      map: this.armorTex,
      color: 0x7b828e,
      roughness: 0.36,
      metalness: 0.86
    });

    // Darker blackened forged iron for joints, visor interior, gorget & rivets
    this.matBlackIron = new THREE.MeshStandardMaterial({
      map: this.armorTex,
      color: 0x3b3f47,
      roughness: 0.44,
      metalness: 0.82
    });

    // Tarnished antique iron-bronze filigree trim
    this.matTarnishedBronze = new THREE.MeshStandardMaterial({
      color: 0x876c4a,
      roughness: 0.40,
      metalness: 0.78
    });

    // Dark gunmetal chainmail underlay (aventail, sleeves, skirt)
    this.matChainmail = new THREE.MeshStandardMaterial({
      map: this.chainmailTex,
      color: 0x626a75,
      roughness: 0.56,
      metalness: 0.72
    });

    // Charred soot-crimson weathered surcoat / tabard cloth
    this.matAshenCloth = new THREE.MeshStandardMaterial({
      color: 0x3d171e,
      emissive: 0x160507,
      emissiveIntensity: 0.25,
      roughness: 0.88,
      metalness: 0.04,
      side: THREE.DoubleSide
    });

    // Aged dark leather straps, baldric & belts
    this.matLeather = new THREE.MeshStandardMaterial({
      color: 0x201815,
      roughness: 0.84,
      metalness: 0.10
    });

    // Pitch-black visor recess
    this.matVisorVoid = new THREE.MeshStandardMaterial({
      color: 0x050507,
      roughness: 0.95,
      metalness: 0.0
    });

    // Subtle smoldering ember glow inside visor & armor fissures (Soul of Cinder signature!)
    this.matEmberGlow = new THREE.MeshStandardMaterial({
      color: 0xffa642,
      emissive: 0xff5a12,
      emissiveIntensity: 1.9,
      roughness: 0.3,
      metalness: 0.1
    });
  }

  _buildCape() {
    const { colorTex, emissiveTex } = createAshenCapeTextures();
    return new SantaCapeCloth(this.scene, null, {
      meshName: 'AshenKnightTatteredCloak',
      texture: colorTex,
      emissiveMap: emissiveTex,
      emissive: 0xff6e24,
      emissiveIntensity: 1.35,
      roughness: 0.86,
      metalness: 0.04,
      alphaTest: 0.42,
      length: 1.08,
      topHalfWidth: 0.22,
      bottomHalfWidth: 0.41,
      hasFurHem: false
    });
  }

  _buildRig() {
    // 1. Pelvis: Chainmail skirt, overlapping steel faulds, hinged hip tassets, heavy sword-belt & tattered tabard
    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, 0.89, 0);
    this.pelvis.rotation.order = 'YXZ';
    this.root.add(this.pelvis);

    // Dark chainmail waist & hip skirt
    const mailSkirt = this._mesh(
      new THREE.CylinderGeometry(0.168, 0.205, 0.24, 14),
      this.matChainmail
    );
    mailSkirt.scale.set(1.04, 1.0, 0.88);
    mailSkirt.position.set(0, -0.04, 0.0);
    this.pelvis.add(mailSkirt);

    // Layered steel fauld waist hoops
    for (let i = 0; i < 2; i++) {
      const fauld = this._mesh(
        new THREE.CylinderGeometry(0.178 + i * 0.014, 0.192 + i * 0.016, 0.064, 14),
        this.matPlate
      );
      fauld.scale.set(1.05, 1.0, 0.88);
      fauld.position.set(0, 0.042 - i * 0.056, 0.004);
      this.pelvis.add(fauld);
    }

    // Thick aged-leather knight sword belt + forged iron buckle
    const beltBand = this._mesh(
      new THREE.CylinderGeometry(0.186, 0.188, 0.058, 16),
      this.matLeather
    );
    beltBand.scale.set(1.05, 1.0, 0.90);
    beltBand.position.set(0, 0.072, 0.006);
    this.pelvis.add(beltBand);

    const buckle = this._mesh(new THREE.BoxGeometry(0.068, 0.062, 0.022), this.matTarnishedBronze);
    buckle.position.set(0, 0.072, 0.172);
    this.pelvis.add(buckle);

    const buckleInset = this._mesh(new THREE.BoxGeometry(0.042, 0.036, 0.026), this.matBlackIron);
    buckleInset.position.set(0, 0.072, 0.174);
    this.pelvis.add(buckleInset);

    // Hinged Armored Hip Tassets flanking left & right thighs
    for (const side of [1, -1]) {
      const tassetGroup = new THREE.Group();
      tassetGroup.position.set(side * 0.185, 0.025, 0.012);
      tassetGroup.rotation.z = side * 0.15;
      for (let l = 0; l < 3; l++) {
        const lame = this._mesh(
          new THREE.BoxGeometry(0.036, 0.068, 0.145 - l * 0.014),
          l % 2 === 0 ? this.matPlate : this.matBlackIron
        );
        lame.position.set(side * (l * 0.006), -l * 0.062, 0);
        tassetGroup.add(lame);
      }
      this.pelvis.add(tassetGroup);
    }

    // Weathered charred crimson-charcoal front & rear knight loincloth tabards
    const frontTabard = this._mesh(new THREE.BoxGeometry(0.118, 0.34, 0.014), this.matAshenCloth);
    frontTabard.position.set(0, -0.14, 0.168);
    frontTabard.rotation.x = -0.06;
    this.pelvis.add(frontTabard);

    const frontTabardTrim = this._mesh(
      new THREE.BoxGeometry(0.122, 0.018, 0.018),
      this.matTarnishedBronze
    );
    frontTabardTrim.position.set(0, -0.285, 0.178);
    this.pelvis.add(frontTabardTrim);

    // 2. Spine / Narrow Armored Waist (athletic knight V-taper!)
    this.spine = new THREE.Group();
    this.spine.position.set(0, 0.08, 0);
    this.spine.rotation.order = 'YXZ';
    this.pelvis.add(this.spine);

    const waistPlate = this._mesh(
      new THREE.CylinderGeometry(0.168, 0.156, 0.22, 14),
      this.matBlackIron
    );
    waistPlate.scale.set(1.04, 1.0, 0.86);
    waistPlate.position.set(0, 0.11, 0.004);
    this.spine.add(waistPlate);

    // Horizontal fluted steel rib-plates wrapping the abdomen
    for (const ry of [0.055, 0.115, 0.172]) {
      const rib = this._mesh(
        new THREE.TorusGeometry(0.154, 0.014, 6, 18),
        this.matPlate
      );
      rib.rotation.x = Math.PI / 2;
      rib.scale.set(1.05, 0.86, 1.0);
      rib.position.set(0, ry, 0.006);
      this.spine.add(rib);
    }

    // 3. Upper Torso / Fluted Gothic Plate Cuirass + Cross-Baldric + Backplate
    this.chestGroup = new THREE.Group();
    this.chestGroup.position.set(0, 0.20, 0);
    this.chestGroup.rotation.order = 'YXZ';
    this.spine.add(this.chestGroup);

    // Broad sculpted V-taper steel cuirass
    const cuirass = this._mesh(
      new THREE.CylinderGeometry(0.215, 0.166, 0.30, 14),
      this.matPlate
    );
    cuirass.scale.set(1.12, 1.0, 0.82);
    cuirass.position.set(0, 0.148, 0.006);
    this.chestGroup.add(cuirass);

    // Raised gothic breastplate pectoral dome & central vertical keel ridge
    const breastDome = this._mesh(new THREE.SphereGeometry(0.188, 14, 10), this.matPlate);
    breastDome.scale.set(1.12, 0.78, 0.76);
    breastDome.position.set(0, 0.175, 0.032);
    this.chestGroup.add(breastDome);

    const centralKeel = this._mesh(new THREE.BoxGeometry(0.022, 0.26, 0.038), this.matPlate);
    centralKeel.position.set(0, 0.152, 0.176);
    this.chestGroup.add(centralKeel);

    // Diagonal leather chest baldric strap + iron harness ring
    const baldric = this._mesh(new THREE.BoxGeometry(0.044, 0.38, 0.016), this.matLeather);
    baldric.position.set(0.01, 0.155, 0.168);
    baldric.rotation.z = -0.64;
    this.chestGroup.add(baldric);

    const backBaldric = this._mesh(new THREE.BoxGeometry(0.044, 0.38, 0.016), this.matLeather);
    backBaldric.position.set(0.01, 0.155, -0.158);
    backBaldric.rotation.z = 0.64;
    this.chestGroup.add(backBaldric);

    // Fluted gothic backplate spine ridge (super readable in 3rd-person camera when cloak billows!)
    const backKeel = this._mesh(new THREE.BoxGeometry(0.028, 0.26, 0.034), this.matBlackIron);
    backKeel.position.set(0, 0.152, -0.162);
    this.chestGroup.add(backKeel);

    // Faint Soul of Cinder glowing ember fissure across chest plate
    const chestEmber = this._mesh(new THREE.BoxGeometry(0.085, 0.008, 0.008), this.matEmberGlow, false);
    chestEmber.position.set(-0.045, 0.185, 0.182);
    chestEmber.rotation.z = 0.38;
    this.chestGroup.add(chestEmber);

    // Articulated Steel Gorget & Layered Mantle Plates securing the tattered cloak
    const gorget = this._mesh(
      new THREE.CylinderGeometry(0.125, 0.185, 0.085, 14),
      this.matBlackIron
    );
    gorget.scale.set(1.16, 1.0, 0.90);
    gorget.position.set(0, 0.285, 0.0);
    this.chestGroup.add(gorget);

    const gorgetTrim = this._mesh(
      new THREE.TorusGeometry(0.132, 0.011, 8, 18),
      this.matTarnishedBronze
    );
    gorgetTrim.rotation.x = Math.PI / 2;
    gorgetTrim.scale.set(1.12, 0.92, 1.0);
    gorgetTrim.position.set(0, 0.312, 0.0);
    this.chestGroup.add(gorgetTrim);

    // Heavy iron cloak clasps on upper chest shoulders
    for (const side of [1, -1]) {
      const clasp = this._mesh(
        new THREE.OctahedronGeometry(0.026, 0),
        this.matTarnishedBronze
      );
      clasp.scale.set(1.0, 1.0, 0.55);
      clasp.position.set(side * 0.122, 0.268, 0.145);
      this.chestGroup.add(clasp);
    }

    // 4. Head Group: Iconic Soul of Cinder / Fluted Gothic Knight Helmet + Jagged Iron Crown!
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.34, 0.008);
    this.headGroup.rotation.order = 'YXZ';
    this.chestGroup.add(this.headGroup);

    // Chainmail coif & neck aventail
    const neckMail = this._mesh(
      new THREE.CylinderGeometry(0.072, 0.095, 0.105, 12),
      this.matChainmail
    );
    neckMail.position.y = 0.045;
    this.headGroup.add(neckMail);

    // Sculpted Armet / Sallet Knight Helmet Skull
    const helmDome = this._mesh(new THREE.SphereGeometry(0.114, 16, 14), this.matPlate);
    helmDome.scale.set(0.92, 1.12, 1.08);
    helmDome.position.set(0, 0.175, -0.002);
    this.headGroup.add(helmDome);

    // Raised Gothic Fluted Helmet Crest Comb running front-to-back over crown
    const helmComb = this._mesh(new THREE.BoxGeometry(0.018, 0.045, 0.215), this.matBlackIron);
    helmComb.position.set(0, 0.282, -0.005);
    this.headGroup.add(helmComb);

    // Fluted cheek & jaw plates tapering forward to an angular pointed knightly chin/bevor
    const helmJaw = this._mesh(
      new THREE.CylinderGeometry(0.096, 0.074, 0.125, 12),
      this.matPlate
    );
    helmJaw.scale.set(0.92, 1.0, 1.14);
    helmJaw.position.set(0, 0.105, 0.018);
    this.headGroup.add(helmJaw);

    // Pointed Armored Visor Beak (upper brow shield + lower breathing bevor with dark eye slit!)
    const visorUpper = this._mesh(new THREE.ConeGeometry(0.094, 0.115, 6), this.matPlate);
    visorUpper.rotation.x = Math.PI * 0.44;
    visorUpper.scale.set(1.02, 0.82, 0.42);
    visorUpper.position.set(0, 0.194, 0.088);
    this.headGroup.add(visorUpper);

    const visorLower = this._mesh(new THREE.ConeGeometry(0.092, 0.125, 6), this.matBlackIron);
    visorLower.rotation.x = Math.PI * 0.56;
    visorLower.scale.set(0.98, 0.86, 0.54);
    visorLower.position.set(0, 0.125, 0.088);
    this.headGroup.add(visorLower);

    // Shadowed dark visor eye-slit + two subtle smoldering cinder eye glints deep inside!
    const visorSlit = this._mesh(new THREE.BoxGeometry(0.118, 0.018, 0.025), this.matVisorVoid, false);
    visorSlit.position.set(0, 0.166, 0.114);
    this.headGroup.add(visorSlit);

    for (const side of [1, -1]) {
      const emberEye = this._mesh(new THREE.BoxGeometry(0.022, 0.006, 0.006), this.matEmberGlow, false);
      emberEye.position.set(side * 0.028, 0.166, 0.124);
      emberEye.rotation.z = side * -0.16;
      this.headGroup.add(emberEye);
    }

    // Rear fluted neck-guard tail (sallet lobster tail) protecting the nape
    const napeGuard = this._mesh(new THREE.BoxGeometry(0.145, 0.082, 0.042), this.matBlackIron);
    napeGuard.position.set(0, 0.095, -0.105);
    napeGuard.rotation.x = 0.36;
    this.headGroup.add(napeGuard);

    // ICONIC SOUL OF CINDER JAGGED FORGED IRON CROWN / CORONET SPIRES wrapping the helmet brow!
    const crownBand = this._mesh(
      new THREE.TorusGeometry(0.104, 0.011, 6, 16),
      this.matTarnishedBronze
    );
    crownBand.rotation.x = Math.PI / 2 - 0.10;
    crownBand.scale.set(0.94, 1.08, 1.0);
    crownBand.position.set(0, 0.232, 0.004);
    this.headGroup.add(crownBand);

    const crownSpikes = [
      // [angleRad around Y (0 = +Z front), height, radius, tiltOut]
      [0.0, 0.108, 0.016, 0.12],
      [0.48, 0.082, 0.013, 0.18],
      [-0.48, 0.086, 0.013, 0.18],
      [1.02, 0.072, 0.012, 0.24],
      [-1.02, 0.068, 0.012, 0.24],
      [1.62, 0.058, 0.011, 0.26],
      [-1.62, 0.062, 0.011, 0.26],
      [2.32, 0.052, 0.010, 0.22],
      [-2.32, 0.050, 0.010, 0.22],
      [Math.PI, 0.056, 0.011, 0.20]
    ];
    for (const [ang, h, rad, tilt] of crownSpikes) {
      const spikePivot = new THREE.Group();
      spikePivot.position.set(Math.sin(ang) * 0.098, 0.236, Math.cos(ang) * 0.110);
      spikePivot.rotation.y = ang;
      spikePivot.rotation.x = tilt;
      const spike = this._mesh(new THREE.ConeGeometry(rad, h, 4), this.matBlackIron);
      spike.position.y = h * 0.5;
      spikePivot.add(spike);
      this.headGroup.add(spikePivot);
    }

    // No floppy Santa hat tail
    this.hoodTail = null;

    // 5. Build Armored Arms (Left +X with iconic taller haute-piece pauldron, Right -X with Claymore!)
    const leftArm = this._buildArm(1);
    this.leftShoulder = leftArm.shoulder;
    this.leftElbow = leftArm.elbow;
    this.leftHand = leftArm.hand;
    this.chestGroup.add(this.leftShoulder);

    // Mount glowing Estus Flask cleanly in the knight's left gauntlet (hidden until drinking!)
    this.estusFlask = createEstusFlaskMesh();
    this.estusFlask.position.set(0.0, -0.025, 0.045);
    this.estusFlask.rotation.set(0.25, 0, -0.18);
    this.leftHand.add(this.estusFlask);

    const rightArm = this._buildArm(-1);
    this.rightShoulder = rightArm.shoulder;
    this.rightElbow = rightArm.elbow;
    this.rightHand = rightArm.hand;
    this.chestGroup.add(this.rightShoulder);

    // Mount Dark Souls Ashen Claymore Greatsword!
    this.sword = new AshenClaymoreSword(this.scene);
    this.sword.group.position.set(-0.01, -0.04, 0.02);
    this.rightHand.add(this.sword.group);

    // 6. Build Armored Knight Legs & Pointed Sabatons
    const leftLeg = this._buildLeg(1);
    this.leftHip = leftLeg.hip;
    this.leftKnee = leftLeg.knee;
    this.leftAnkle = leftLeg.ankle;
    this.pelvis.add(this.leftHip);

    const rightLeg = this._buildLeg(-1);
    this.rightHip = rightLeg.hip;
    this.rightKnee = rightLeg.knee;
    this.rightAnkle = rightLeg.ankle;
    this.pelvis.add(this.rightHip);
  }

  _buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.250, 0.236, 0);

    // Layered Gothic Steel Pauldron (asymmetrical: Left +1 has taller fluted haute-piece neck guard!)
    const pauldronMain = this._mesh(
      new THREE.SphereGeometry(0.096, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      this.matPlate
    );
    pauldronMain.scale.set(1.06, 0.92, 1.08);
    pauldronMain.rotation.z = side * -0.42;
    pauldronMain.position.set(side * 0.012, 0.024, 0);
    shoulder.add(pauldronMain);

    // Secondary overlapping shoulder lame below main dome
    const pauldronLame = this._mesh(
      new THREE.CylinderGeometry(0.072, 0.082, 0.068, 12, 1, false),
      this.matBlackIron
    );
    pauldronLame.position.set(side * 0.012, -0.056, 0);
    pauldronLame.rotation.z = side * -0.14;
    shoulder.add(pauldronLame);

    // Tarnished bronze edge trim band on pauldron
    const pauldronTrim = this._mesh(
      new THREE.TorusGeometry(0.078, 0.009, 6, 14),
      this.matTarnishedBronze
    );
    pauldronTrim.rotation.x = Math.PI / 2;
    pauldronTrim.rotation.y = side * -0.22;
    pauldronTrim.position.set(side * 0.012, -0.028, 0);
    shoulder.add(pauldronTrim);

    // Left shoulder haute-piece upright gothic flange (signature Dark Souls asymmetrical knight armor!)
    if (side === 1) {
      const hautePiece = this._mesh(new THREE.BoxGeometry(0.018, 0.092, 0.105), this.matPlate);
      hautePiece.position.set(-0.048, 0.082, -0.004);
      hautePiece.rotation.z = 0.28;
      shoulder.add(hautePiece);

      const hauteRim = this._mesh(new THREE.BoxGeometry(0.022, 0.014, 0.112), this.matTarnishedBronze);
      hauteRim.position.set(-0.060, 0.124, -0.004);
      hauteRim.rotation.z = 0.28;
      shoulder.add(hauteRim);
    }

    // Chainmail sleeve + plate rerebrace
    const upperArm = this._mesh(
      new THREE.CapsuleGeometry(0.050, 0.19, 5, 10),
      this.matChainmail
    );
    upperArm.position.set(0, -0.145, 0);
    shoulder.add(upperArm);

    const rerebrace = this._mesh(
      new THREE.CylinderGeometry(0.056, 0.050, 0.12, 10),
      this.matPlate
    );
    rerebrace.position.set(0, -0.155, 0);
    shoulder.add(rerebrace);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.27, 0);
    shoulder.add(elbow);

    // Winged gothic elbow cop (couter)
    const couter = this._mesh(new THREE.OctahedronGeometry(0.054, 1), this.matBlackIron);
    couter.scale.set(0.95, 1.0, 1.15);
    couter.position.set(side * 0.012, 0, -0.012);
    elbow.add(couter);

    const couterFin = this._mesh(new THREE.ConeGeometry(0.020, 0.058, 4), this.matPlate);
    couterFin.rotation.x = -Math.PI * 0.55;
    couterFin.position.set(side * 0.02, 0, -0.056);
    elbow.add(couterFin);

    // Fluted forged steel vambrace (forearm plate)
    const vambrace = this._mesh(
      new THREE.CylinderGeometry(0.052, 0.042, 0.20, 10),
      this.matPlate
    );
    vambrace.position.set(0, -0.125, 0);
    elbow.add(vambrace);

    const wristCuff = this._mesh(
      new THREE.CylinderGeometry(0.048, 0.055, 0.045, 10),
      this.matBlackIron
    );
    wristCuff.position.set(0, -0.225, 0);
    elbow.add(wristCuff);

    const hand = new THREE.Group();
    hand.position.set(0, -0.26, 0);
    elbow.add(hand);

    // Articulated Plated Steel Gauntlet
    const gauntlet = this._mesh(new THREE.BoxGeometry(0.056, 0.088, 0.072), this.matBlackIron);
    gauntlet.position.set(0, -0.03, 0.01);
    hand.add(gauntlet);

    const knucklePlate = this._mesh(new THREE.BoxGeometry(0.062, 0.022, 0.032), this.matPlate);
    knucklePlate.position.set(0, -0.042, 0.036);
    hand.add(knucklePlate);

    return { shoulder, elbow, hand };
  }

  _buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.108, -0.04, 0);
    hip.rotation.order = 'YZX';

    // Dark chainmail trousers under curved steel thigh plate (cuisse)
    const thighMail = this._mesh(
      new THREE.CapsuleGeometry(0.068, 0.27, 6, 10),
      this.matChainmail
    );
    thighMail.position.set(0, -0.20, 0);
    hip.add(thighMail);

    const cuisse = this._mesh(
      new THREE.CylinderGeometry(0.076, 0.064, 0.25, 10),
      this.matPlate
    );
    cuisse.position.set(0, -0.21, 0.014);
    hip.add(cuisse);

    const knee = new THREE.Group();
    knee.position.set(0, -0.41, 0);
    hip.add(knee);

    // Pointed gothic knee guard (poleyn) with outer side wing
    const poleyn = this._mesh(new THREE.OctahedronGeometry(0.064, 1), this.matBlackIron);
    poleyn.scale.set(0.96, 1.08, 1.12);
    poleyn.position.set(0, 0, 0.022);
    knee.add(poleyn);

    const poleynWing = this._mesh(new THREE.BoxGeometry(0.024, 0.074, 0.076), this.matPlate);
    poleynWing.position.set(side * 0.062, 0, 0.008);
    knee.add(poleynWing);

    // Fluted Steel Greaves (armored shins)
    const greave = this._mesh(
      new THREE.CylinderGeometry(0.062, 0.048, 0.34, 10),
      this.matPlate
    );
    greave.position.set(0, -0.205, 0.004);
    knee.add(greave);

    const shinRidge = this._mesh(new THREE.BoxGeometry(0.016, 0.30, 0.022), this.matBlackIron);
    shinRidge.position.set(0, -0.205, 0.056);
    knee.add(shinRidge);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.40, 0);
    ankle.rotation.order = 'XZY';
    knee.add(ankle);

    // Articulated Gothic Steel Sabatons (pointed knight boots)
    const ankleGuard = this._mesh(
      new THREE.CylinderGeometry(0.054, 0.056, 0.085, 10),
      this.matBlackIron
    );
    ankleGuard.position.set(0, -0.01, 0);
    ankle.add(ankleGuard);

    const sabatonFoot = this._mesh(new THREE.BoxGeometry(0.096, 0.064, 0.22), this.matPlate);
    sabatonFoot.position.set(0, -0.042, 0.055);
    ankle.add(sabatonFoot);

    const sabatonToe = this._mesh(new THREE.ConeGeometry(0.048, 0.11, 6), this.matBlackIron);
    sabatonToe.rotation.x = Math.PI / 2;
    sabatonToe.scale.set(1.0, 1.0, 0.65);
    sabatonToe.position.set(0, -0.045, 0.195);
    ankle.add(sabatonToe);

    return { hip, knee, ankle };
  }
}
