import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

export interface StudioRig {
  envMap: THREE.Texture;
  dispose: () => void;
}

/**
 * Generates an authentic photography studio softbox environment via PMREMGenerator,
 * a true 3D curved dark-teal studio cyclorama dome (so planar floor reflections reflect
 * the studio backdrop seamlessly), and a velvety dark reflective floor that fades
 * imperceptibly into the studio horizon with zero circular or square edges.
 */
export function setupStudioEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer
): StudioRig {
  // 1. Procedural Studio Softbox Environment Map for realistic PBR metal reflections
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b1f21);

  const topBox = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(3.1, 2.8, 2.3), side: THREE.DoubleSide })
  );
  topBox.position.set(0, 11, 2);
  topBox.rotation.x = Math.PI / 2;
  envScene.add(topBox);

  const keyBox = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.9, 2.5, 1.95), side: THREE.DoubleSide })
  );
  keyBox.position.set(-10, 6, 9);
  keyBox.lookAt(0, 2, 0);
  envScene.add(keyBox);

  const rimStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 1.25, 1.28), side: THREE.DoubleSide })
  );
  rimStrip.position.set(11, 5, -4);
  rimStrip.lookAt(0, 3, 0);
  envScene.add(rimStrip);

  const fillCard = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 4),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.68, 0.56), side: THREE.DoubleSide })
  );
  fillCard.position.set(0, -1, 11);
  fillCard.lookAt(0, 2, 0);
  envScene.add(fillCard);

  const envFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.06, 0.1, 0.11), side: THREE.DoubleSide })
  );
  envFloor.position.set(0, -5, 0);
  envFloor.rotation.x = -Math.PI / 2;
  envScene.add(envFloor);

  const envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 1.0;
  pmrem.dispose();

  // 2. True 3D Studio Cyclorama Dome (renders smoothly in both main camera and Reflector!)
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = 512;
  bgCanvas.height = 512;
  const bgCtx = bgCanvas.getContext('2d')!;
  const grad = bgCtx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#091f21');
  grad.addColorStop(0.32, '#102e31');
  grad.addColorStop(0.50, '#133437');
  grad.addColorStop(0.58, '#0c1c1e');
  grad.addColorStop(1.0, '#0a1415');
  bgCtx.fillStyle = grad;
  bgCtx.fillRect(0, 0, 512, 512);

  const bgTex = new THREE.CanvasTexture(bgCanvas);
  bgTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = new THREE.Color(0x0b1c1e);
  scene.fog = new THREE.FogExp2(0x0b1c1e, 0.036);

  const domeGeo = new THREE.SphereGeometry(52, 48, 32);
  const domeMat = new THREE.MeshBasicMaterial({
    map: bgTex,
    side: THREE.BackSide,
    fog: false,
  });
  const studioDome = new THREE.Mesh(domeGeo, domeMat);
  scene.add(studioDome);

  // 3. Studio Lighting Setup (Key + Fill + Rim + Shadow Caster)
  const hemiLight = new THREE.HemisphereLight(0xcce6e8, 0x221912, 0.48);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffefd4, 2.5);
  keyLight.position.set(-7.5, 11.5, 8.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 35;
  keyLight.shadow.camera.left = -7.5;
  keyLight.shadow.camera.right = 7.5;
  keyLight.shadow.camera.top = 9.0;
  keyLight.shadow.camera.bottom = -5.5;
  keyLight.shadow.bias = -0.00035;
  keyLight.shadow.normalBias = 0.018;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x84cfd4, 1.15);
  rimLight.position.set(8.5, 7.0, -7.5);
  scene.add(rimLight);

  const frontSpot = new THREE.SpotLight(0xffe7bd, 8.0, 26, Math.PI / 4.5, 0.65, 1.6);
  frontSpot.position.set(2.2, 6.2, 8.4);
  frontSpot.target.position.set(0, 1.2, 1.0);
  scene.add(frontSpot);
  scene.add(frontSpot.target);

  // 4. Seamless Full-Horizon Reflective Satin Studio Floor (zero circle edge, zero square edge!)
  const floorGeo = new THREE.CircleGeometry(46, 72);
  const reflector = new Reflector(floorGeo, {
    clipBias: 0.003,
    textureWidth: Math.min(1536, window.innerWidth * Math.min(window.devicePixelRatio, 2)),
    textureHeight: Math.min(1536, window.innerHeight * Math.min(window.devicePixelRatio, 2)),
    color: 0x3b484a,
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = -0.004;
  scene.add(reflector);

  // Semi-transparent satin dark floor overlay that shares the exact fog & blends seamlessly into the horizon
  const glazeMat = new THREE.MeshStandardMaterial({
    color: 0x0c1718,
    roughness: 0.72,
    metalness: 0.05,
    envMapIntensity: 0.12,
    transparent: true,
    opacity: 0.78,
  });
  const glazeFloor = new THREE.Mesh(floorGeo, glazeMat);
  glazeFloor.rotation.x = -Math.PI / 2;
  glazeFloor.position.y = 0.0;
  scene.add(glazeFloor);

  // Dedicated soft shadow catcher directly on top of the floor under the machine
  const shadowGeo = new THREE.CircleGeometry(18, 48);
  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.48 });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.002;
  shadowPlane.receiveShadow = true;
  scene.add(shadowPlane);

  return {
    envMap: envRT.texture,
    dispose: () => {
      envRT.dispose();
      bgTex.dispose();
      domeGeo.dispose();
      domeMat.dispose();
      reflector.dispose();
      floorGeo.dispose();
      shadowGeo.dispose();
      glazeMat.dispose();
      shadowMat.dispose();
    },
  };
}
