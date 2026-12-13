import * as THREE from 'three';

// Zajedničke ravni reza za sve materijale (mijenjaju se u mjestu, bez re-kompajliranja).
export const cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1000); // horizontalni rez
export const sectionPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1000); // vertikalni presjek
export const clipPlanes: THREE.Plane[] = [cutPlane, sectionPlane];
