import * as THREE from 'three';
import { GLTFLoader as GLTFLoaderBase } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
// 180차: 저장소 GLB는 meshopt로 압축돼 있다(tools/compress_glb.sh). 모든 GLTFLoader가 압축을 풀 수 있게 기본으로 디코더를 단다.
class GLTFLoader extends GLTFLoaderBase { constructor(manager) { super(manager); this.setMeshoptDecoder(MeshoptDecoder); } }
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'; // 183차: 맵 정적 조각 합치기
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

