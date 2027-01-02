// AI-assisted original floor implementation for @Angus20030.
import * as THREE from 'three/webgpu';
import RAPIER from '@dimforge/rapier3d-compat';
import { BODY_CENTER, PLAYER_START } from './floor.config.js';
export const Action = {
    light: 1, heavy: 2, dodge: 4, use: 8, heal: 16, assist: 32, menu: 64, lock: 128,
};
const keysToAction = {
    KeyJ: Action.light, KeyK: Action.heavy, Space: Action.dodge, KeyE: Action.use,
    KeyR: Action.heal, KeyQ: Action.assist, Escape: Action.menu, Tab: Action.menu,
    KeyF: Action.lock,
};
const moveKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
export function createControls(canvas, game) {
    const events = new AbortController();
    const signal = events.signal;
    const keys = new Set();
    let buttons = 0, guardTouch = false, stickId = -1, cameraFinger = -1;
    let touchStartX = 0, touchStartY = 0, cameraX = 0, cameraY = 0;
    let stickX = 0, stickY = 0;
    const state = { yaw: 0, pitch: .32, x: 0, z: 0, guard: false, sprint: false, look: 1 };
    const joystick = game.querySelector('#move-stick');
    const nub = joystick.firstElementChild;
    function turn(x, y) {
        state.yaw -= x * .004 * state.look;
        state.pitch = THREE.MathUtils.clamp(state.pitch + y * .004 * state.look, -.03, 1.08);
    }
    window.addEventListener('keydown', event => {
        if (document.activeElement?.closest('input, textarea, select'))
            return;
        if (keysToAction[event.code] || moveKeys.has(event.code) || event.code === 'KeyL')
            event.preventDefault();
        keys.add(event.code);
        if (!event.repeat)
            buttons |= keysToAction[event.code] ?? 0;
    }, { signal });
    window.addEventListener('keyup', event => keys.delete(event.code), { signal });
    const clear = () => {
        keys.clear();
        buttons = 0;
        guardTouch = false;
        stickX = 0;
        stickY = 0;
        stickId = cameraFinger = -1;
        nub.style.transform = '';
    };
    window.addEventListener('blur', clear, { signal });
    document.addEventListener('visibilitychange', clear, { signal });
    document.addEventListener('mousemove', event => {
        if (document.pointerLockElement === canvas)
            turn(event.movementX, event.movementY);
    }, { signal });
    function pointerLock() {
        if (document.pointerLockElement === canvas || !canvas.requestPointerLock)
            return;
        try {
            const result = canvas.requestPointerLock();
            if (result)
                void result.catch(() => { });
        }
        catch { /* drag remains available */ }
    }
    canvas.addEventListener('contextmenu', event => event.preventDefault(), { signal });
    canvas.addEventListener('pointerdown', event => {
        if (document.pointerLockElement === canvas) {
            if (event.button === 0)
                buttons |= Action.light;
            if (event.button === 2)
                guardTouch = true;
            return;
        }
        if (event.pointerType === 'mouse' && event.button === 0 && document.fullscreenElement)
            pointerLock();
        if (cameraFinger !== -1)
            return;
        cameraFinger = event.pointerId;
        cameraX = event.clientX;
        cameraY = event.clientY;
        canvas.setPointerCapture(event.pointerId);
    }, { signal });
    canvas.addEventListener('pointermove', event => {
        if (cameraFinger !== event.pointerId || document.pointerLockElement === canvas)
            return;
        turn(event.clientX - cameraX, event.clientY - cameraY);
        cameraX = event.clientX;
        cameraY = event.clientY;
    }, { signal });
    const releaseCamera = (event) => {
        if (event.pointerId === cameraFinger)
            cameraFinger = -1;
        guardTouch = false;
    };
    canvas.addEventListener('pointerup', releaseCamera, { signal });
    canvas.addEventListener('pointercancel', releaseCamera, { signal });
    canvas.addEventListener('lostpointercapture', releaseCamera, { signal });
    canvas.addEventListener('dblclick', pointerLock, { signal });
    joystick.addEventListener('pointerdown', event => {
        if (stickId !== -1)
            return;
        stickId = event.pointerId;
        touchStartX = event.clientX;
        touchStartY = event.clientY;
        joystick.setPointerCapture(stickId);
    }, { signal });
    joystick.addEventListener('pointermove', event => {
        if (event.pointerId !== stickId)
            return;
        const x = event.clientX - touchStartX, y = event.clientY - touchStartY;
        const scale = Math.max(35, Math.hypot(x, y));
        stickX = x / scale;
        stickY = -y / scale;
        nub.style.transform = `translate(${stickX * 26}px, ${-stickY * 26}px)`;
    }, { signal });
    const releaseStick = (event) => {
        if (event.pointerId !== stickId)
            return;
        stickId = -1;
        stickX = stickY = 0;
        nub.style.transform = '';
    };
    joystick.addEventListener('pointerup', releaseStick, { signal });
    joystick.addEventListener('pointercancel', releaseStick, { signal });
    joystick.addEventListener('lostpointercapture', releaseStick, { signal });
    for (const button of game.querySelectorAll('[data-control]')) {
        const label = button.dataset.control;
        if (label === 'guard') {
            button.addEventListener('pointerdown', event => {
                guardTouch = true;
                button.setPointerCapture(event.pointerId);
            }, { signal });
            button.addEventListener('pointerup', () => { guardTouch = false; }, { signal });
            button.addEventListener('pointercancel', () => { guardTouch = false; }, { signal });
            button.addEventListener('lostpointercapture', () => { guardTouch = false; }, { signal });
        }
        else {
            const flag = Action[label];
            button.addEventListener('click', () => { buttons |= flag; }, { signal });
        }
    }
    function poll() {
        const forward = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown')) + stickY;
        const side = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')) + stickX;
        const size = Math.max(1, Math.hypot(forward, side));
        const cx = Math.cos(state.yaw), cz = Math.sin(state.yaw);
        state.x = (forward * cx - side * cz) / size;
        state.z = (forward * cz + side * cx) / size;
        state.guard = guardTouch || keys.has('KeyL');
        state.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
        const input = buttons;
        buttons = 0;
        return input;
    }
    return { state, poll, clear, dispose: () => events.abort() };
}
export function createMover(world) {
    const at = new THREE.Vector3(...PLAYER_START);
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(at.x, at.y + BODY_CENTER, at.z));
    const collider = world.createCollider(RAPIER.ColliderDesc.capsule(.53, .34), body);
    const controller = world.createCharacterController(.025);
    controller.enableSnapToGround(.33);
    controller.enableAutostep(.37, .28, false);
    controller.setMaxSlopeClimbAngle(Math.PI / 3.3);
    const wanted = { x: 0, y: 0, z: 0 };
    const actual = { x: 0, y: 0, z: 0 };
    const next = { x: 0, y: 0, z: 0 };
    let velocityY = 0;
    let grounded = false;
    function drive(x, z, dt) {
        velocityY = Math.max(-22, velocityY - 21 * dt);
        wanted.x = x * dt;
        wanted.y = velocityY * dt;
        wanted.z = z * dt;
        controller.computeColliderMovement(collider, wanted);
        controller.computedMovement(actual);
        grounded = controller.computedGrounded();
        if (grounded)
            velocityY = -.7;
        at.x += actual.x;
        at.y += actual.y;
        at.z += actual.z;
        next.x = at.x;
        next.y = at.y + BODY_CENTER;
        next.z = at.z;
        body.setNextKinematicTranslation(next);
        world.step();
    }
    function warp(x, y, z) {
        velocityY = 0;
        at.set(x, y + .03, z);
        next.x = x;
        next.y = at.y + BODY_CENTER;
        next.z = z;
        body.setTranslation(next, true);
        body.setNextKinematicTranslation(next);
        world.step();
    }
    return { at, drive, warp, isGrounded: () => grounded, dispose: () => world.removeCharacterController(controller) };
}
export function createCameraRig(camera) {
    const focus = new THREE.Vector3();
    const eye = new THREE.Vector3();
    const look = new THREE.Vector3();
    let ready = false;
    function follow(at, yaw, pitch, dt, shake, cinematic) {
        const h = Math.cos(pitch) * (7.7 + cinematic * 2.5);
        const turnX = Math.cos(yaw);
        const turnZ = Math.sin(yaw);
        eye.set(at.x - turnX * h + turnZ * 1.55, at.y + 2.2 + Math.sin(pitch) * 5.9, at.z - turnZ * h - turnX * 1.55);
        look.set(at.x + turnX * (3.9 + cinematic * 6), at.y + 1.57, at.z + turnZ * (3.9 + cinematic * 6));
        if (ready) {
            camera.position.lerp(eye, 1 - Math.exp(-dt * 7.5));
            focus.lerp(look, 1 - Math.exp(-dt * 9));
        }
        else {
            camera.position.copy(eye);
            focus.copy(look);
            ready = true;
        }
        camera.position.y += Math.sin(performance.now() * .065) * shake;
        camera.lookAt(focus);
    }
    return { follow, cut: () => { ready = false; } };
}
