import './style.css';
import type { ModelInfo } from './viewer';
import { Viewer3D } from './viewer';

// DOM Elements
const app = document.getElementById('app')!;

// Build UI
app.innerHTML = `
  <div class="header">
    <div class="header-left">
      <div class="header-logo">3D</div>
      <div>
        <span class="header-title">万能 3D 查看器</span>
        <span class="header-subtitle">本地解析 · 零上传</span>
      </div>
    </div>
    <div class="header-actions">
      <button id="btn-load" class="btn btn-primary">
        <span>📂</span> 打开文件
      </button>
      <button id="btn-info" class="btn">
        <span>ℹ️</span> 信息
      </button>
    </div>
  </div>

  <div class="main-container">
    <div class="viewer-area" id="viewer-area">
      <div id="canvas-container"></div>
      
      <div class="drop-zone" id="drop-zone">
        <div class="drop-card">
          <div class="drop-icon">📦</div>
          <div class="drop-title">拖放 3D 文件到此处</div>
          <div class="drop-desc">或点击选择文件</div>
          <button class="btn btn-primary" id="btn-select-file" style="margin: 0 auto;">
            <span>📂</span> 选择文件
          </button>
          <div class="drop-formats">
            <strong>支持的格式：</strong>
            <div class="format-badges">
              <span class="badge supported">.GLB</span>
              <span class="badge supported">.GLTF</span>
              <span class="badge supported">.OBJ</span>
              <span class="badge supported">.STL</span>
              <span class="badge supported">.PLY</span>
              <span class="badge supported">.FBX</span>
              <span class="badge supported">.3MF</span>
              <span class="badge supported">.STEP</span>
              <span class="badge supported">.STP</span>
              <span class="badge unsupported">.SLDASM</span>
            </div>
          </div>
          <div class="drop-hint">文件不会上传到任何服务器，全部在本地浏览器解析</div>
        </div>
      </div>
      
      <div class="loading-overlay hidden" id="loading-overlay">
        <div class="spinner"></div>
        <div class="loading-text" id="loading-text">正在加载...</div>
        <div class="loading-subtext" id="loading-subtext"></div>
      </div>
      
      <div class="toolbar" id="toolbar">
        <button class="toolbar-btn" id="tb-reset" title="重置视角">🎯</button>
        <button class="toolbar-btn" id="tb-grid" title="切换网格">⊞</button>
        <button class="toolbar-btn" id="tb-axes" title="切换坐标轴">📐</button>
        <button class="toolbar-btn" id="tb-wireframe" title="线框模式">▦</button>
        <div class="toolbar-separator"></div>
        <button class="toolbar-btn" id="tb-screenshot" title="截图">📷</button>
        <button class="toolbar-btn" id="tb-fullscreen" title="全屏">⛶</button>
      </div>
    </div>
    
    <div class="info-panel hidden" id="info-panel">
      <div class="panel-section">
        <div class="panel-title">文件信息</div>
        <div class="info-row">
          <span class="info-label">文件名</span>
          <span class="info-value" id="info-file-name">-</span>
        </div>
        <div class="info-row">
          <span class="info-label">格式</span>
          <span class="info-value" id="info-format">-</span>
        </div>
        <div class="info-row">
          <span class="info-label">大小</span>
          <span class="info-value" id="info-size">-</span>
        </div>
      </div>
      
      <div class="panel-section">
        <div class="panel-title">几何统计</div>
        <div class="info-row">
          <span class="info-label">顶点数</span>
          <span class="info-value" id="info-vertices">-</span>
        </div>
        <div class="info-row">
          <span class="info-label">面数</span>
          <span class="info-value" id="info-faces">-</span>
        </div>
      </div>
      
      <div class="panel-section">
        <div class="panel-title">尺寸</div>
        <div class="info-row">
          <span class="info-label">X (宽)</span>
          <span class="info-value" id="info-bbox-x">-</span>
        </div>
        <div class="info-row">
          <span class="info-label">Y (高)</span>
          <span class="info-value" id="info-bbox-y">-</span>
        </div>
        <div class="info-row">
          <span class="info-label">Z (深)</span>
          <span class="info-value" id="info-bbox-z">-</span>
        </div>
      </div>
      
      <div class="panel-section">
        <div class="panel-title">中心点</div>
        <div class="info-row">
          <span class="info-label">X</span>
          <span class="info-value" id="info-center-x">-</span>
        </div>
        <div class="info-row">
          <span class="info-label">Y</span>
          <span class="info-value" id="info-center-y">-</span>
        </div>
        <div class="info-row">
          <span class="info-label">Z</span>
          <span class="info-value" id="info-center-z">-</span>
        </div>
      </div>
    </div>
  </div>
  
  <div class="toast-container" id="toast-container"></div>
  <input type="file" class="input-file" id="input-file" accept=".glb,.gltf,.obj,.stl,.ply,.fbx,.3mf,.step,.stp,.sldasm,.sldprt" />
`;

// Initialize Viewer
const canvasContainer = document.getElementById('canvas-container')!;
const viewer = new Viewer3D(canvasContainer);

// UI Elements
const dropZone = document.getElementById('drop-zone')!;
const loadingOverlay = document.getElementById('loading-overlay')!;
const loadingText = document.getElementById('loading-text')!;
const infoPanel = document.getElementById('info-panel')!;
const inputFile = document.getElementById('input-file') as HTMLInputElement;
const toastContainer = document.getElementById('toast-container')!;
const toolbar = document.getElementById('toolbar')!;

// State
let isWireframe = false;
let hasModel = false;

// Callbacks
viewer.setCallbacks(
  (info: ModelInfo) => updateInfoPanel(info),
  (loading: boolean, message?: string) => {
    if (loading) {
      loadingOverlay.classList.remove('hidden');
      if (message) {
        loadingText.textContent = message;
      } else {
        loadingText.textContent = '正在加载...';
      }
    } else {
      loadingOverlay.classList.add('hidden');
    }
  }
);

// Info Panel
function updateInfoPanel(info: ModelInfo) {
  document.getElementById('info-file-name')!.textContent = info.fileName;
  document.getElementById('info-format')!.textContent = info.fileFormat;
  document.getElementById('info-size')!.textContent = info.fileSize;
  document.getElementById('info-vertices')!.textContent = info.vertices.toLocaleString();
  document.getElementById('info-faces')!.textContent = info.faces.toLocaleString();
  document.getElementById('info-bbox-x')!.textContent = info.boundingBox.x.toFixed(3) + ' mm';
  document.getElementById('info-bbox-y')!.textContent = info.boundingBox.y.toFixed(3) + ' mm';
  document.getElementById('info-bbox-z')!.textContent = info.boundingBox.z.toFixed(3) + ' mm';
  document.getElementById('info-center-x')!.textContent = info.center.x.toFixed(3) + ' mm';
  document.getElementById('info-center-y')!.textContent = info.center.y.toFixed(3) + ' mm';
  document.getElementById('info-center-z')!.textContent = info.center.z.toFixed(3) + ' mm';
  
  infoPanel.classList.remove('hidden');
  hasModel = true;
  dropZone.classList.add('hidden');
}

// Toast
function showToast(message: string, type: 'success' | 'error' | 'warning' = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const icon = type === 'success' ? '✅' : type === 'error' ? '❌' : '⚠️';
  toast.innerHTML = `<span class="toast-icon">${icon}</span><span class="toast-message">${message}</span>`;
  toastContainer.appendChild(toast);
  
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// File Handling
async function handleFile(file: File) {
  try {
    await viewer.loadFile(file);
    showToast(`成功加载: ${file.name}`, 'success');
  } catch (err: any) {
    showToast(err.message || '文件加载失败', 'error');
  }
}

// Event Listeners - Drag & Drop
dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('drag-over');
});

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  const files = e.dataTransfer?.files;
  if (files && files.length > 0) {
    handleFile(files[0]);
  }
});

// File Input
inputFile.addEventListener('change', (e) => {
  const files = (e.target as HTMLInputElement).files;
  if (files && files.length > 0) {
    handleFile(files[0]);
  }
});

// Buttons
document.getElementById('btn-select-file')!.addEventListener('click', () => inputFile.click());
document.getElementById('btn-load')!.addEventListener('click', () => inputFile.click());

document.getElementById('btn-info')!.addEventListener('click', () => {
  infoPanel.classList.toggle('hidden');
});

// Toolbar
document.getElementById('tb-reset')!.addEventListener('click', () => {
  viewer.resetView();
});

document.getElementById('tb-grid')!.addEventListener('click', () => {
  viewer.toggleGrid();
});

document.getElementById('tb-axes')!.addEventListener('click', () => {
  viewer.toggleAxes();
});

document.getElementById('tb-wireframe')!.addEventListener('click', () => {
  isWireframe = !isWireframe;
  viewer.setWireframe(isWireframe);
  document.getElementById('tb-wireframe')!.classList.toggle('active', isWireframe);
});

document.getElementById('tb-screenshot')!.addEventListener('click', () => {
  const dataUrl = viewer.screenshot();
  const link = document.createElement('a');
  link.download = `screenshot_${Date.now()}.png`;
  link.href = dataUrl;
  link.click();
  showToast('截图已保存', 'success');
});

document.getElementById('tb-fullscreen')!.addEventListener('click', () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen();
  } else {
    document.exitFullscreen();
  }
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && hasModel) {
    dropZone.classList.remove('hidden');
    infoPanel.classList.add('hidden');
    viewer.clearModel();
    hasModel = false;
  }
  if (e.key === 'i' || e.key === 'I') {
    infoPanel.classList.toggle('hidden');
  }
  if (e.key === 'o' || e.key === 'O') {
    inputFile.click();
  }
  if (e.key === 'w' || e.key === 'W') {
    isWireframe = !isWireframe;
    viewer.setWireframe(isWireframe);
    document.getElementById('tb-wireframe')!.classList.toggle('active', isWireframe);
  }
  if (e.key === 'r' || e.key === 'R') {
    viewer.resetView();
  }
  if (e.key === 'F11') {
    e.preventDefault();
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
    } else {
      document.exitFullscreen();
    }
  }
});

// Visibility check for toolbar
toolbar.style.display = 'none';
const observer = new MutationObserver(() => {
  toolbar.style.display = hasModel ? 'flex' : 'none';
});
observer.observe(dropZone, { attributes: true, attributeFilter: ['class'] });

// Initial check
if (hasModel) toolbar.style.display = 'flex';
