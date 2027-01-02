// Quest-target glow: the shared one (docs/shared/outline/target.js) with this floor's three.js.
import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createTargetOutline } from '../../shared/outline/target.js';

export const createOutline = targets => createTargetOutline(T, mergeVertices, targets);
