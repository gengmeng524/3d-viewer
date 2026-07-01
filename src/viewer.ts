import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Dynamic import for opencascade to avoid build issues
let opencascadeModule: any = null;

export interface ModelInfo {
  vertices: number;
  faces: number;
  edges: number;
  fileName: string;
  fileSize: string;
  fileFormat: string;
  boundingBox: { x: number; y: number; z: number };
  center: { x: number; y: number; z: number };
}

export class Viewer3D {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private container: HTMLElement;
  private currentModel: THREE.Group | null = null;
  private gridHelper: THREE.GridHelper;
  private axesHelper: THREE.AxesHelper;
  private lights: THREE.Light[] = [];
  private onInfoUpdate?: (info: ModelInfo) => void;
  private onLoading?: (loading: boolean, message?: string) => void;
  private occ: any = null;

  constructor(container: HTMLElement) {
    this.container = container;
    
    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0a0a);
    
    // Camera
    const aspect = container.clientWidth / container.clientHeight;
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 10000);
    this.camera.position.set(5, 5, 5);
    
    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    container.appendChild(this.renderer.domElement);
    
    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 0.1;
    this.controls.maxDistance = 1000;
    
    // Grid
    this.gridHelper = new THREE.GridHelper(20, 20, 0x444444, 0x222222);
    this.scene.add(this.gridHelper);
    
    // Axes
    this.axesHelper = new THREE.AxesHelper(2);
    this.scene.add(this.axesHelper);
    
    // Lights
    this.setupLights();
    
    // Events
    window.addEventListener('resize', this.onResize);
    this.animate();
  }

  setCallbacks(onInfoUpdate?: (info: ModelInfo) => void, onLoading?: (loading: boolean, message?: string) => void) {
    this.onInfoUpdate = onInfoUpdate;
    this.onLoading = onLoading;
  }

  private setupLights() {
    // Ambient
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    this.scene.add(ambientLight);
    this.lights.push(ambientLight);
    
    // Directional (main)
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(5, 10, 7);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    this.scene.add(dirLight);
    this.lights.push(dirLight);
    
    // Fill light
    const fillLight = new THREE.DirectionalLight(0x8888ff, 0.3);
    fillLight.position.set(-5, 5, -5);
    this.scene.add(fillLight);
    this.lights.push(fillLight);
    
    // Rim light
    const rimLight = new THREE.DirectionalLight(0xffaa88, 0.3);
    rimLight.position.set(0, -5, 5);
    this.scene.add(rimLight);
    this.lights.push(rimLight);
  }

  private onResize = () => {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private animate = () => {
    requestAnimationFrame(this.animate);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  async loadFile(file: File): Promise<void> {
    const ext = file.name.split('.').pop()?.toLowerCase();
    const fileSize = this.formatFileSize(file.size);
    
    this.onLoading?.(true, `正在解析 ${file.name}...`);
    
    try {
      switch (ext) {
        case 'glb':
        case 'gltf':
          await this.loadGLTF(file);
          break;
        case 'obj':
          await this.loadOBJ(file);
          break;
        case 'stl':
          await this.loadSTL(file);
          break;
        case 'ply':
          await this.loadPLY(file);
          break;
        case 'fbx':
          await this.loadFBX(file);
          break;
        case '3mf':
          await this.load3MF(file);
          break;
        case 'step':
        case 'stp':
          await this.loadSTEP(file);
          break;
        case 'sldasm':
        case 'sldprt':
          throw new Error('SolidWorks 原生格式 (.SLDASM/.SLDPRT) 无法直接在浏览器中解析。请使用 SolidWorks 或 eDrawings 将文件导出为 .STEP、.GLB 或 .STL 格式后再导入。');
        default:
          throw new Error(`不支持的文件格式: .${ext}`);
      }
      
      if (this.currentModel) {
        this.updateInfo(file.name, fileSize, ext?.toUpperCase() || 'UNKNOWN');
      }
    } catch (err) {
      throw err;
    } finally {
      this.onLoading?.(false);
    }
  }

  private formatFileSize(bytes: number): string {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  private async loadGLTF(file: File): Promise<void> {
    const url = URL.createObjectURL(file);
    const loader = new GLTFLoader();
    
    return new Promise((resolve, reject) => {
      loader.load(url, (gltf: GLTF) => {
        this.clearModel();
        this.currentModel = gltf.scene;
        this.scene.add(this.currentModel);
        this.fitCameraToModel();
        URL.revokeObjectURL(url);
        resolve();
      }, undefined, (err: any) => {
        URL.revokeObjectURL(url);
        reject(new Error('GLTF 解析失败: ' + err.message));
      });
    });
  }

  private async loadOBJ(file: File): Promise<void> {
    const url = URL.createObjectURL(file);
    const loader = new OBJLoader();
    
    return new Promise((resolve, reject) => {
      loader.load(url, (obj) => {
        this.clearModel();
        this.currentModel = obj;
        this.scene.add(this.currentModel);
        this.fitCameraToModel();
        URL.revokeObjectURL(url);
        resolve();
      }, undefined, (err: any) => {
        URL.revokeObjectURL(url);
        reject(new Error('OBJ 解析失败: ' + err.message));
      });
    });
  }

  private async loadSTL(file: File): Promise<void> {
    const arrayBuffer = await file.arrayBuffer();
    const loader = new STLLoader();
    const geometry = loader.parse(arrayBuffer);
    
    this.clearModel();
    const material = new THREE.MeshStandardMaterial({ 
      color: 0xcccccc, 
      metalness: 0.3, 
      roughness: 0.4 
    });
    const mesh = new THREE.Mesh(geometry, material);
    this.currentModel = new THREE.Group();
    this.currentModel.add(mesh);
    this.scene.add(this.currentModel);
    this.fitCameraToModel();
  }

  private async loadPLY(file: File): Promise<void> {
    const url = URL.createObjectURL(file);
    const loader = new PLYLoader();
    
    return new Promise((resolve, reject) => {
      loader.load(url, (geometry) => {
        this.clearModel();
        geometry.computeVertexNormals();
        const material = new THREE.MeshStandardMaterial({ 
          vertexColors: true, 
          metalness: 0.3, 
          roughness: 0.4 
        });
        const mesh = new THREE.Mesh(geometry, material);
        this.currentModel = new THREE.Group();
        this.currentModel.add(mesh);
        this.scene.add(this.currentModel);
        this.fitCameraToModel();
        URL.revokeObjectURL(url);
        resolve();
      }, undefined, (err: any) => {
        URL.revokeObjectURL(url);
        reject(new Error('PLY 解析失败: ' + err.message));
      });
    });
  }

  private async loadFBX(file: File): Promise<void> {
    const url = URL.createObjectURL(file);
    const loader = new FBXLoader();
    
    return new Promise((resolve, reject) => {
      loader.load(url, (fbx) => {
        this.clearModel();
        this.currentModel = fbx;
        this.scene.add(this.currentModel);
        this.fitCameraToModel();
        URL.revokeObjectURL(url);
        resolve();
      }, undefined, (err: any) => {
        URL.revokeObjectURL(url);
        reject(new Error('FBX 解析失败: ' + err.message));
      });
    });
  }

  private async load3MF(file: File): Promise<void> {
    const url = URL.createObjectURL(file);
    const loader = new ThreeMFLoader();
    
    return new Promise((resolve, reject) => {
      loader.load(url, (obj) => {
        this.clearModel();
        this.currentModel = obj;
        this.scene.add(this.currentModel);
        this.fitCameraToModel();
        URL.revokeObjectURL(url);
        resolve();
      }, undefined, (err: any) => {
        URL.revokeObjectURL(url);
        reject(new Error('3MF 解析失败: ' + err.message));
      });
    });
  }

  private async loadSTEP(file: File): Promise<void> {
    if (!this.occ) {
      this.onLoading?.(true, '正在加载 OpenCASCADE WASM (约 66MB)...');
      
      if (!opencascadeModule) {
        // @ts-ignore
        const occ = await import(/* @vite-ignore */ '/opencascade.js');
        opencascadeModule = occ.default || (occ as any);
      }
      
      this.occ = await new opencascadeModule({
        locateFile(path: string) {
          if (path.endsWith('.wasm')) {
            return '/opencascade.wasm';
          }
          return path;
        }
      });
      
      this.onLoading?.(true, '正在解析 STEP 文件...');
    }
    
    const arrayBuffer = await file.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);
    
    // Write to virtual filesystem
    const fileName = file.name;
    this.occ.FS.createDataFile('/', fileName, uint8Array, true, true);
    
    try {
      const reader = new this.occ.STEPControl_Reader_1();
      const status = reader.ReadFile(fileName);
      
      if (status !== this.occ.IFSelect_ReturnStatus.IFSelect_RetDone) {
        throw new Error('STEP 文件读取失败');
      }
      
      reader.TransferRoots(new this.occ.Message_ProgressRange_1());
      const shape = reader.OneShape();
      
      if (shape.IsNull()) {
        throw new Error('STEP 文件不包含有效的几何形状');
      }
      
      // Convert to Three.js mesh
      const mesh = this.occShapeToMesh(shape);
      
      this.clearModel();
      this.currentModel = mesh;
      this.scene.add(this.currentModel);
      this.fitCameraToModel();
      
    } finally {
      // Cleanup virtual filesystem
      try {
        this.occ.FS.unlink(fileName);
      } catch (e) {}
    }
  }

  private occShapeToMesh(shape: any): THREE.Group {
    const group = new THREE.Group();
    const explorer = new this.occ.TopExp_Explorer_2();
    const faceType = this.occ.TopAbs_ShapeEnum.TopAbs_FACE;
    
    explorer.Init(shape, faceType, this.occ.TopAbs_ShapeEnum.TopAbs_SHAPE);
    
    let faceCount = 0;
    const faces: THREE.Mesh[] = [];
    
    while (explorer.More()) {
      const face = this.occ.TopoDS.Face_1(explorer.Current());
      const triangulation = this.occ.BRep_Tool.Triangulation(face, new this.occ.TopLoc_Location_1());
      
      if (triangulation && !triangulation.IsNull()) {
        const vertices = [];
        const indices = [];
        
        const tri = triangulation.get();
        const nbNodes = tri.NbNodes();
        const nbTriangles = tri.NbTriangles();
        
        for (let i = 1; i <= nbNodes; i++) {
          const node = tri.Node(i);
          vertices.push(node.X(), node.Y(), node.Z());
        }
        
        for (let i = 1; i <= nbTriangles; i++) {
          const triangle = tri.Triangle(i);
          const [n1, n2, n3] = [triangle.Value(1), triangle.Value(2), triangle.Value(3)];
          indices.push(n1 - 1, n2 - 1, n3 - 1);
        }
        
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        
        const material = new THREE.MeshStandardMaterial({
          color: new THREE.Color().setHSL((faceCount * 0.1) % 1, 0.6, 0.6),
          metalness: 0.2,
          roughness: 0.6,
          side: THREE.DoubleSide
        });
        
        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        faces.push(mesh);
        faceCount++;
      }
      
      explorer.Next();
    }
    
    // For large models, merge geometries for better performance
    if (faces.length > 200) {
      const mergedGeometry = new THREE.BufferGeometry();
      const allPositions: number[] = [];
      const allNormals: number[] = [];
      const allColors: number[] = [];
      const allIndices: number[] = [];
      let indexOffset = 0;
      
      for (const face of faces) {
        const geo = face.geometry as THREE.BufferGeometry;
        const pos = geo.attributes.position;
        const norm = geo.attributes.normal;
        const color = (face.material as THREE.MeshStandardMaterial).color;
        
        for (let i = 0; i < pos.count; i++) {
          allPositions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
          allNormals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
          allColors.push(color.r, color.g, color.b);
        }
        
        const index = geo.index!;
        for (let i = 0; i < index.count; i++) {
          allIndices.push(indexOffset + index.getX(i));
        }
        indexOffset += pos.count;
      }
      
      mergedGeometry.setIndex(allIndices);
      mergedGeometry.setAttribute('position', new THREE.Float32BufferAttribute(allPositions, 3));
      mergedGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(allNormals, 3));
      mergedGeometry.setAttribute('color', new THREE.Float32BufferAttribute(allColors, 3));
      
      const mergedMaterial = new THREE.MeshStandardMaterial({
        vertexColors: true,
        metalness: 0.2,
        roughness: 0.6,
        side: THREE.DoubleSide
      });
      
      const mergedMesh = new THREE.Mesh(mergedGeometry, mergedMaterial);
      group.add(mergedMesh);
    } else {
      for (const face of faces) {
        group.add(face);
      }
    }
    
    return group;
  }

  private fitCameraToModel() {
    if (!this.currentModel) return;
    
    const box = new THREE.Box3().setFromObject(this.currentModel);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    
    if (maxDim === 0) return;
    
    const distance = maxDim * 1.5 / Math.tan(Math.PI * this.camera.fov / 360);
    this.camera.position.set(
      center.x + distance * 0.8,
      center.y + distance * 0.6,
      center.z + distance * 0.8
    );
    this.camera.lookAt(center);
    this.controls.target.copy(center);
    this.controls.update();
    
    // Adjust grid
    this.gridHelper.position.set(center.x, box.min.y, center.z);
    const gridSize = Math.max(maxDim * 2, 10);
    this.gridHelper.scale.set(gridSize / 10, 1, gridSize / 10);
  }

  private updateInfo(fileName: string, fileSize: string, fileFormat: string) {
    if (!this.currentModel || !this.onInfoUpdate) return;
    
    let vertices = 0;
    let faces = 0;
    
    this.currentModel.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) {
        const geo = mesh.geometry;
        vertices += geo.attributes.position?.count || 0;
        faces += geo.index?.count ? geo.index.count / 3 : (geo.attributes.position?.count || 0) / 3;
      }
    });
    
    const box = new THREE.Box3().setFromObject(this.currentModel);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    
    this.onInfoUpdate({
      vertices,
      faces: Math.floor(faces),
      edges: 0,
      fileName,
      fileSize,
      fileFormat,
      boundingBox: { x: size.x, y: size.y, z: size.z },
      center: { x: center.x, y: center.y, z: center.z }
    });
  }

  clearModel() {
    if (this.currentModel) {
      this.scene.remove(this.currentModel);
      this.currentModel.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach(m => m.dispose());
          } else {
            mesh.material.dispose();
          }
        }
      });
      this.currentModel = null;
    }
  }

  resetView() {
    this.fitCameraToModel();
  }

  toggleGrid() {
    this.gridHelper.visible = !this.gridHelper.visible;
  }

  toggleAxes() {
    this.axesHelper.visible = !this.axesHelper.visible;
  }

  setWireframe(enabled: boolean) {
    this.currentModel?.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.material) {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (Array.isArray(mat)) {
          mat.forEach(m => (m as THREE.MeshStandardMaterial).wireframe = enabled);
        } else {
          mat.wireframe = enabled;
        }
      }
    });
  }

  screenshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  dispose() {
    window.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
    this.controls.dispose();
    this.container.removeChild(this.renderer.domElement);
  }
}
