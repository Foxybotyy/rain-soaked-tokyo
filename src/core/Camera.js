import * as THREE from 'three/webgpu';

// Default camera matched to the supplied street photography reference
export const REFERENCE_CAMERA = {
  position: new THREE.Vector3(0.56, 1.66, 4.35),
  target: new THREE.Vector3(-0.78, 2.02, -22.0),
  fov: 50,
  near: 0.05,
  far: 320
};

export function createCamera() {
  const camera = new THREE.PerspectiveCamera(
    REFERENCE_CAMERA.fov,
    window.innerWidth / window.innerHeight,
    REFERENCE_CAMERA.near,
    REFERENCE_CAMERA.far
  );
  camera.position.copy(REFERENCE_CAMERA.position);
  camera.lookAt(REFERENCE_CAMERA.target);
  return camera;
}
