// ====================================================================
// LILY 3D ENGINE — WebGL / Three.js Parametric Botanical Renderer
// Modela la doble curvatura real (cúpula en capullo, embudo en centro,
// cuchara transversal y reflexión en punta) con Z-buffer real y
// sombreado abaxial/adaxial.
// ====================================================================

// Preset guardado para la iluminación de atardecer / hora dorada (ciclo día-noche en tiempo real)
window.LILY_SUNSET_PRESET = {
  keyLightPosition: [6.6, 5.8, 8.6],
  sunDir: [0.56, 0.49, 0.67],
  sunColor: [1.00, 0.95, 0.83],
  keyLightIntensity: 1.38,
  ambientIntensity: 0.86,
  shadowOpacity: 0.68,
  shadowRadius: 0.85,
  groundDayBias: 0.44,
  groundDayDapple: 0.72,
  groundDayTint: [1.05, 1.01, 0.80],
  grassRootAOFloor: 0.13,
  grassDayBaseFill: 0.34,
  grassFlowerShadowFloor: 0.46,
  grassDayTint: [1.06, 1.01, 0.82]
};

window.Lily3DController = class Lily3DController {
  constructor(containerEl, petalsConfig, onPetalClick) {
    this.container = containerEl;
    this.petalsConfig = petalsConfig;
    this.onPetalClick = onPetalClick;

    this.bloomProgress = 0; // 0 = capullo cerrado, 1 = flor abierta arqueada
    this.lastStamenP = -1;
    this.targetHoverId = null;
    this.hoverAmount = {};
    this.petalEntries = [];
    this.stamenEntries = [];
    this.clockStart = performance.now();
    this.breathingEnabled = false;

    this.SEGS_U = 36;
    this.SEGS_V = 60;
    this.dayFactor = 0.0;
    this.dayUniform = { value: 0.0 };
    this.cloudTimeUniform = { value: 0.0 };
    this.envMaterialEntries = [];
    this.sideBudEntries = [];
    this._focusWorldPos = new THREE.Vector3();
    this.frameCount = 0;
    this.isTabHidden = typeof document !== 'undefined' ? Boolean(document.hidden) : false;
    this.groundZ = -5.42;

    // 5 puntos discretos del ciclo día-noche (con transiciones suaves sin costo extra de rayos)
    const sunset = window.LILY_SUNSET_PRESET || {};
    this.TIME_PRESETS = {
      noche: {
        dayFactor: 0.0,
        motesOpacity: 1.0,
        defaultBloom: 0.0,
        skyHex: 0x0b1424,
        keyPos: [-5.2, -6.0, 9.2],
        keyCol: [0.36, 0.50, 0.86],
        keyInt: 0.24,
        ambSky: [0.14, 0.22, 0.42],
        ambGround: [0.03, 0.05, 0.10],
        ambInt: 0.15,
        rimCol: [0.32, 0.48, 0.84],
        rimInt: 0.14,
        shadowOpacity: 0.24,
        shadowRadius: 2.6,
        groundTint: [0.94, 1.06, 0.80],
        grassTint: [1.03, 1.06, 0.92]
      },
      amanecer: {
        dayFactor: 0.82,
        motesOpacity: 0.22,
        defaultBloom: 0.78,
        skyHex: 0x6b5d69,
        keyPos: [-9.2, 4.2, 5.2],
        keyCol: [1.00, 0.74, 0.56],
        keyInt: 1.15,
        ambSky: [0.62, 0.68, 0.92],
        ambGround: [0.16, 0.22, 0.14],
        ambInt: 0.64,
        rimCol: [0.76, 0.86, 1.00],
        rimInt: 0.38,
        shadowOpacity: 0.54,
        shadowRadius: 1.35,
        groundTint: [1.04, 0.92, 0.78],
        grassTint: [1.06, 0.94, 0.82]
      },
      mediodia: {
        dayFactor: 1.0,
        motesOpacity: 0.0,
        defaultBloom: 1.0,
        skyHex: 0x96ad68,
        keyPos: [5.4, 3.6, 11.4],
        keyCol: [1.00, 0.98, 0.91],
        keyInt: 1.32,
        ambSky: [0.93, 0.96, 1.00],
        ambGround: [0.24, 0.34, 0.14],
        ambInt: 1.02,
        rimCol: [1.00, 0.96, 0.90],
        rimInt: 0.36,
        shadowOpacity: 0.28,
        shadowRadius: 2.4,
        groundTint: [0.94, 1.06, 0.80],
        grassTint: [1.03, 1.06, 0.92]
      },
      atardecer: {
        dayFactor: 0.88,
        motesOpacity: 0.16,
        defaultBloom: 0.96,
        skyHex: 0x6b4e38,
        keyPos: sunset.keyLightPosition || [6.6, 5.8, 8.6],
        keyCol: sunset.sunColor ? [sunset.sunColor[0], sunset.sunColor[1] * 0.93, sunset.sunColor[2] * 0.80] : [1.00, 0.88, 0.66],
        keyInt: sunset.keyLightIntensity || 1.38,
        ambSky: [0.78, 0.68, 0.66],
        ambGround: [0.26, 0.20, 0.09],
        ambInt: sunset.ambientIntensity || 0.86,
        rimCol: [1.00, 0.74, 0.48],
        rimInt: 0.48,
        shadowOpacity: sunset.shadowOpacity || 0.68,
        shadowRadius: sunset.shadowRadius || 0.85,
        groundTint: sunset.groundDayTint || [1.05, 1.01, 0.80],
        grassTint: sunset.grassDayTint || [1.06, 1.01, 0.82]
      },
      anochecer: {
        dayFactor: 0.26,
        motesOpacity: 0.78,
        defaultBloom: 0.44,
        skyHex: 0x1b2442,
        keyPos: [9.4, -2.6, 4.2],
        keyCol: [0.58, 0.56, 0.92],
        keyInt: 0.48,
        ambSky: [0.28, 0.36, 0.64],
        ambGround: [0.06, 0.08, 0.14],
        ambInt: 0.32,
        rimCol: [0.82, 0.50, 0.64],
        rimInt: 0.36,
        shadowOpacity: 0.36,
        shadowRadius: 2.2,
        groundTint: [0.84, 0.88, 1.08],
        grassTint: [0.86, 0.92, 1.12]
      }
    };
    this.activeTimeKey = 'noche';
    this.currentAtmo = this.cloneAtmoPreset(this.TIME_PRESETS.noche);
    this.atmoTransition = null;
    this.orbit = {
      azimuth: 0,
      targetAzimuth: 0,
      polarOffset: 0,
      targetPolarOffset: 0,
      distScale: 1.0,
      targetDistScale: 1.0
    };
    this.justDragged = false;

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        this.isTabHidden = Boolean(document.hidden);
      });
    }

    this.initScene();
    this.buildLily();
    this.initFastDepthProxies();
    this.applyCurrentAtmosphere();
    this.setupInteractions();
    this.animate();
  }

  initScene() {
    const width = this.container.clientWidth || window.innerWidth || 520;
    const height = this.container.clientHeight || window.innerHeight || 520;

    this.scene = new THREE.Scene();

    // Paleta atmosférica lineal (Día soleado en pradera ↔ Noche lunar)
    this.skyDayColor = new THREE.Color(0x96ad68).convertSRGBToLinear();
    this.skyDuskColor = new THREE.Color(0x524638).convertSRGBToLinear();
    this.skyNightColor = new THREE.Color(0x0b1424).convertSRGBToLinear();
    this.currentSkyColor = this.skyNightColor.clone();
    this.scene.background = this.currentSkyColor;

    // Cámara con Z arriba para órbita horizontal 360° estable sin inclinación lateral
    this.camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 75);
    this.camera.up.set(0, 0, 1);
    this.camera.position.set(0, -9.4, 6.2);
    this.camera.lookAt(0, 0, -1.75);

    this.renderer = new THREE.WebGLRenderer({
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    // Mapa de entorno PBR natural (cielo + rebote verde de pradera)
    this.initStudioEnvironment();

    // Iluminación diurna (sol alto de mediodía con relleno atmosférico suave) y nocturna (luna plata-azulada)
    this.ambientLight = new THREE.HemisphereLight(0xf3f9ff, 0x455c28, 1.02);
    this.scene.add(this.ambientLight);

    this.keyLight = new THREE.DirectionalLight(0xfff9ea, 1.32);
    this.keyLight.position.set(5.4, 3.6, 11.4);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = 1536;
    this.keyLight.shadow.mapSize.height = 1536;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 34;
    const d = 9.6;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.00022;
    this.keyLight.shadow.normalBias = 0.028;
    this.keyLight.shadow.radius = 2.4;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xffead8, 0.42);
    this.rimLight.position.set(-4.6, -3.5, 4.4);
    this.scene.add(this.rimLight);

    // Suelo de pradera (humus orgánico + hojarasca + sombra real de césped, arbusto parcial, flor y tallo)
    this.buildGrassMeadow();

    // Pivote anclado en el suelo (groundZ) para que el tallo nazca fijo en la tierra mientras la flor flexa con el viento
    this.flowerPivot = new THREE.Group();
    this.flowerPivot.position.set(0, 0, this.groundZ);
    this.scene.add(this.flowerPivot);

    this.flowerGroup = new THREE.Group();
    this.flowerGroup.position.set(0, 0, -this.groundZ);
    this.flowerPivot.add(this.flowerGroup);

    // Cabezal floral con cabeceo botánico natural (en lugar de mirar verticalmente recto a +Z)
    this.flowerHead = new THREE.Group();
    this.flowerHead.position.set(0, 0, -0.88);
    this.flowerGroup.add(this.flowerHead);

    this.flowerHeadContent = new THREE.Group();
    this.flowerHeadContent.position.set(0, 0, 0.88);
    this.flowerHead.add(this.flowerHeadContent);

    this.flowerFocusTarget = new THREE.Object3D();
    this.flowerFocusTarget.position.set(0, 0, 0.05);
    this.flowerHeadContent.add(this.flowerFocusTarget);

    // Luz puntual difusa azul-celeste que sigue al pétalo activo iluminando todo su entorno
    this.hoverLight = new THREE.PointLight(0x9ed8ff, 0, 6.4, 1.45);
    this.hoverLight.position.set(0, 0, 0.8);
    this.flowerHeadContent.add(this.hoverLight);

    // Post-procesado cinematográfico tipo filtro Black Mist de difusión amplia (doble octava)
    this.initBlackMistPostProcess(width, height);

    // Manejo de resize responsivo (PC y móvil)
    window.addEventListener('resize', () => this.handleResize());
  }

  initBlackMistPostProcess(width, height) {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const rtW = Math.max(4, Math.floor(width * dpr));
    const rtH = Math.max(4, Math.floor(height * dpr));
    const blurW1 = Math.max(4, Math.floor(rtW * 0.25));
    const blurH1 = Math.max(4, Math.floor(rtH * 0.25));
    const blurW2 = Math.max(4, Math.floor(rtW * 0.09));
    const blurH2 = Math.max(4, Math.floor(rtH * 0.09));
    const blurWLeaf = Math.max(4, Math.floor(rtW * 0.16));
    const blurHLeaf = Math.max(4, Math.floor(rtH * 0.16));
    const dofW = Math.max(4, Math.floor(rtW * 0.34));
    const dofH = Math.max(4, Math.floor(rtH * 0.34));

    const useHalfFloat = this.renderer.capabilities.isWebGL2 || Boolean(this.renderer.extensions.get('OES_texture_half_float'));
    const rtOpts = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: useHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType
    };

    const useMSAA = this.renderer.capabilities.isWebGL2 && typeof THREE.WebGLMultisampleRenderTarget === 'function';
    if (useMSAA) {
      this.rtScene = new THREE.WebGLMultisampleRenderTarget(rtW, rtH, rtOpts);
      this.rtScene.samples = 4;
    } else {
      this.rtScene = new THREE.WebGLRenderTarget(rtW, rtH, rtOpts);
    }
    this.rtBlurA = new THREE.WebGLRenderTarget(blurW1, blurH1, rtOpts);
    this.rtBlurB = new THREE.WebGLRenderTarget(blurW1, blurH1, rtOpts);
    this.rtBlurC = new THREE.WebGLRenderTarget(blurW2, blurH2, rtOpts);
    this.rtBlurD = new THREE.WebGLRenderTarget(blurW2, blurH2, rtOpts);

    // Buffers dedicados para difuminado tipo vidrio mate detrás de las hojas
    this.rtLeafBg = new THREE.WebGLRenderTarget(blurWLeaf, blurHLeaf, rtOpts);
    this.rtLeafA = new THREE.WebGLRenderTarget(blurWLeaf, blurHLeaf, rtOpts);
    this.rtLeafB = new THREE.WebGLRenderTarget(blurWLeaf, blurHLeaf, rtOpts);
    this.renderResolution = new THREE.Vector2(rtW, rtH);
    this.frostedLeafUniform = { value: this.rtLeafB.texture };

    // Buffers dedicados para Depth-of-Field (desenfoque gaussiano enfocado únicamente en el lirio)
    const hasDepthTex = this.renderer.capabilities.isWebGL2 || Boolean(this.renderer.extensions.get('WEBGL_depth_texture'));
    if (hasDepthTex && typeof THREE.DepthTexture === 'function') {
      const depthTex = new THREE.DepthTexture(dofW, dofH);
      depthTex.format = THREE.DepthFormat;
      depthTex.type = this.renderer.capabilities.isWebGL2 ? THREE.UnsignedIntType : THREE.UnsignedShortType;
      depthTex.minFilter = THREE.NearestFilter;
      depthTex.magFilter = THREE.NearestFilter;
      this.rtDofDepth = new THREE.WebGLRenderTarget(dofW, dofH, {
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        depthBuffer: true,
        stencilBuffer: false,
        depthTexture: depthTex
      });
      this.rtDofA = new THREE.WebGLRenderTarget(dofW, dofH, rtOpts);
      this.rtDofB = new THREE.WebGLRenderTarget(dofW, dofH, rtOpts);
    }
    this.dofUniforms = {
      uNear: { value: this.camera ? this.camera.near : 0.1 },
      uFar: { value: this.camera ? this.camera.far : 75.0 },
      uFocusDist: { value: 15.0 },
      uFocalRange: { value: 1.75 },
      uDofMaxDist: { value: 4.1 },
      uDofEnabled: { value: this.rtDofDepth ? 1.0 : 0.0 }
    };

    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quadGeo = new THREE.PlaneGeometry(2, 2);

    const blurVert = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `;

    // Pasada 1: Extracción suave de altas luces y aura azulada + blur horizontal (octava media)
    this.blurMatH = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: this.rtScene.texture },
        uTexel: { value: new THREE.Vector2(1.0 / rtW, 1.0 / rtH) },
        uDayFactor: { value: 0.0 }
      },
      vertexShader: blurVert,
      fragmentShader: `
        uniform sampler2D tInput;
        uniform vec2 uTexel;
        uniform float uDayFactor;
        varying vec2 vUv;
        vec4 sampleBloom(vec2 uv) {
          vec3 col = texture2D(tInput, clamp(uv, vec2(0.0), vec2(1.0))).rgb;
          if (!(col.r >= 0.0 && col.g >= 0.0 && col.b >= 0.0)) col = vec3(0.0);
          col = clamp(col, vec3(0.0), vec3(6.0));
          float lum = dot(col, vec3(0.299, 0.587, 0.114));
          float threshLo = mix(0.45, 0.52, uDayFactor);
          float threshHi = mix(0.95, 1.25, uDayFactor);
          float highlight = smoothstep(threshLo, threshHi, lum);
          float blueAura = clamp((col.b - max(col.r, col.g * 0.92)) * 2.2, 0.0, 1.0);
          float fireflyGlow = clamp((col.g - col.b * 1.4) * 1.6, 0.0, 1.0) * (1.0 - uDayFactor);
          float mask = clamp(max(highlight, max(blueAura * 0.95, fireflyGlow * 0.9)), 0.0, 1.35);
          return vec4(col * mask, mask);
        }
        void main() {
          vec4 sum = vec4(0.0);
          sum += sampleBloom(vUv - vec2(uTexel.x * 16.0, 0.0)) * 0.045;
          sum += sampleBloom(vUv - vec2(uTexel.x * 11.5, 0.0)) * 0.085;
          sum += sampleBloom(vUv - vec2(uTexel.x * 7.0, 0.0)) * 0.125;
          sum += sampleBloom(vUv - vec2(uTexel.x * 3.2, 0.0)) * 0.155;
          sum += sampleBloom(vUv) * 0.18;
          sum += sampleBloom(vUv + vec2(uTexel.x * 3.2, 0.0)) * 0.155;
          sum += sampleBloom(vUv + vec2(uTexel.x * 7.0, 0.0)) * 0.125;
          sum += sampleBloom(vUv + vec2(uTexel.x * 11.5, 0.0)) * 0.085;
          sum += sampleBloom(vUv + vec2(uTexel.x * 16.0, 0.0)) * 0.045;
          gl_FragColor = sum;
        }
      `,
      depthTest: false,
      depthWrite: false
    });

    const gaussFragment = (axis) => `
      uniform sampler2D tInput;
      uniform vec2 uTexel;
      varying vec2 vUv;
      void main() {
        vec2 stepVec = ${axis === 'y' ? 'vec2(0.0, uTexel.y)' : 'vec2(uTexel.x, 0.0)'};
        vec4 sum = vec4(0.0);
        sum += texture2D(tInput, vUv - stepVec * 8.0) * 0.045;
        sum += texture2D(tInput, vUv - stepVec * 5.6) * 0.085;
        sum += texture2D(tInput, vUv - stepVec * 3.4) * 0.125;
        sum += texture2D(tInput, vUv - stepVec * 1.6) * 0.155;
        sum += texture2D(tInput, vUv) * 0.18;
        sum += texture2D(tInput, vUv + stepVec * 1.6) * 0.155;
        sum += texture2D(tInput, vUv + stepVec * 3.4) * 0.125;
        sum += texture2D(tInput, vUv + stepVec * 5.6) * 0.085;
        sum += texture2D(tInput, vUv + stepVec * 8.0) * 0.045;
        gl_FragColor = sum;
      }
    `;

    // Pasada 2: Blur vertical (octava media 0.25x)
    this.blurMatV = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: this.rtBlurA.texture },
        uTexel: { value: new THREE.Vector2(1.0 / blurW1, 1.0 / blurH1) }
      },
      vertexShader: blurVert,
      fragmentShader: gaussFragment('y'),
      depthTest: false,
      depthWrite: false
    });

    // Pasada 3 y 4: Segunda octava de difusión ultra-amplia (0.09x) para halación sedosa sin borde
    this.blurMatH2 = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: this.rtBlurB.texture },
        uTexel: { value: new THREE.Vector2(1.0 / blurW2, 1.0 / blurH2) }
      },
      vertexShader: blurVert,
      fragmentShader: gaussFragment('x'),
      depthTest: false,
      depthWrite: false
    });

    this.blurMatV2 = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: this.rtBlurC.texture },
        uTexel: { value: new THREE.Vector2(1.0 / blurW2, 1.0 / blurH2) }
      },
      vertexShader: blurVert,
      fragmentShader: gaussFragment('y'),
      depthTest: false,
      depthWrite: false
    });

    // Pasadas de difuminado amplio para transmisión tipo vidrio mate en las hojas
    this.leafBlurH = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: this.rtLeafBg.texture },
        uTexel: { value: new THREE.Vector2(1.65 / blurWLeaf, 1.65 / blurHLeaf) }
      },
      vertexShader: blurVert,
      fragmentShader: gaussFragment('x'),
      depthTest: false,
      depthWrite: false
    });
    this.leafBlurV = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: this.rtLeafA.texture },
        uTexel: { value: new THREE.Vector2(1.65 / blurWLeaf, 1.65 / blurHLeaf) }
      },
      vertexShader: blurVert,
      fragmentShader: gaussFragment('y'),
      depthTest: false,
      depthWrite: false
    });

    const dofCommonGLSL = `
      uniform float uNear;
      uniform float uFar;
      uniform float uFocusDist;
      uniform float uFocalRange;
      uniform float uDofMaxDist;
      float sampleViewDist(sampler2D depthTex, vec2 uv) {
        float rawD = texture2D(depthTex, clamp(uv, vec2(0.001), vec2(0.999))).x;
        float zNdc = rawD * 2.0 - 1.0;
        return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - zNdc * (uFar - uNear)));
      }
      float computeCoC(sampler2D depthTex, vec2 uv) {
        float viewDist = sampleViewDist(depthTex, uv);
        float bgBlur = smoothstep(uFocalRange * 0.65, uFocalRange + uDofMaxDist, max(0.0, viewDist - uFocusDist));
        float fgBlur = 1.0 - smoothstep(max(0.5, uFocusDist - uFocalRange - 4.0), max(0.6, uFocusDist - uFocalRange * 0.85), viewDist);
        return clamp(max(bgBlur, fgBlur * 0.88), 0.0, 1.0);
      }
    `;

    if (this.rtDofDepth) {
      this.dofDownMat = new THREE.ShaderMaterial({
        uniforms: {
          tInput: { value: this.rtScene.texture },
          tDepth: { value: this.rtDofDepth.depthTexture },
          uTexelBase: { value: new THREE.Vector2(1.0 / rtW, 1.0 / rtH) },
          uNear: this.dofUniforms.uNear,
          uFar: this.dofUniforms.uFar,
          uFocusDist: this.dofUniforms.uFocusDist,
          uFocalRange: this.dofUniforms.uFocalRange,
          uDofMaxDist: this.dofUniforms.uDofMaxDist
        },
        vertexShader: blurVert,
        fragmentShader: `
          uniform sampler2D tInput;
          uniform sampler2D tDepth;
          uniform vec2 uTexelBase;
          varying vec2 vUv;
          ${dofCommonGLSL}
          void main() {
            float coc = computeCoC(tDepth, vUv);
            // Pre-filtro Box 2x2 sobre rtScene para eliminar moire del cesped y empaquetar CoC en Alpha
            vec2 o = uTexelBase * 0.95;
            vec3 c0 = clamp(texture2D(tInput, vUv + vec2(-o.x, -o.y)).rgb, vec3(0.0), vec3(8.0));
            vec3 c1 = clamp(texture2D(tInput, vUv + vec2( o.x, -o.y)).rgb, vec3(0.0), vec3(8.0));
            vec3 c2 = clamp(texture2D(tInput, vUv + vec2(-o.x,  o.y)).rgb, vec3(0.0), vec3(8.0));
            vec3 c3 = clamp(texture2D(tInput, vUv + vec2( o.x,  o.y)).rgb, vec3(0.0), vec3(8.0));
            vec3 avg = (c0 + c1 + c2 + c3) * 0.25;
            if (!(avg.r >= 0.0 && avg.g >= 0.0 && avg.b >= 0.0)) avg = vec3(0.0);
            gl_FragColor = vec4(avg, coc);
          }
        `,
        depthTest: false,
        depthWrite: false
      });

      const makeDofPass = (axis, inputTex, texelVec) => new THREE.ShaderMaterial({
        uniforms: {
          tInput: { value: inputTex },
          uTexel: { value: texelVec }
        },
        vertexShader: blurVert,
        fragmentShader: `
          uniform sampler2D tInput;
          uniform vec2 uTexel;
          varying vec2 vUv;
          void tapDof(vec2 uv, float gw, float centerCoc, inout vec3 acc, inout float wSum) {
            vec4 s = texture2D(tInput, clamp(uv, vec2(0.001), vec2(0.999)));
            if (!(s.r >= 0.0 && s.g >= 0.0 && s.b >= 0.0)) return;
            // Proteger al lirio nítido (s.a ~ 0) de sangrar halo blanco hacia el césped borroso
            float allow = (centerCoc > 0.08) ? smoothstep(0.04, 0.36, s.a) : 1.0;
            float w = gw * (0.02 + 0.98 * allow);
            acc += clamp(s.rgb, vec3(0.0), vec3(8.0)) * w;
            wSum += w;
          }
          void main() {
            vec4 c = texture2D(tInput, vUv);
            float centerCoc = c.a;
            float spread = 0.38 + 0.98 * centerCoc;
            vec2 stepVec = ${axis === 'y' ? 'vec2(0.0, uTexel.y)' : 'vec2(uTexel.x, 0.0)'} * spread;
            vec3 acc = vec3(0.0);
            float wSum = 0.0;
            tapDof(vUv - stepVec * 4.2, 0.045, centerCoc, acc, wSum);
            tapDof(vUv - stepVec * 3.1, 0.085, centerCoc, acc, wSum);
            tapDof(vUv - stepVec * 2.0, 0.125, centerCoc, acc, wSum);
            tapDof(vUv - stepVec * 1.0, 0.155, centerCoc, acc, wSum);
            tapDof(vUv,                  0.180, centerCoc, acc, wSum);
            tapDof(vUv + stepVec * 1.0, 0.155, centerCoc, acc, wSum);
            tapDof(vUv + stepVec * 2.0, 0.125, centerCoc, acc, wSum);
            tapDof(vUv + stepVec * 3.1, 0.085, centerCoc, acc, wSum);
            tapDof(vUv + stepVec * 4.2, 0.045, centerCoc, acc, wSum);
            vec3 col = (wSum > 0.0001) ? (acc / wSum) : clamp(c.rgb, vec3(0.0), vec3(8.0));
            gl_FragColor = vec4(col, centerCoc);
          }
        `,
        depthTest: false,
        depthWrite: false
      });

      this.dofMatH = makeDofPass('x', this.rtDofB.texture, new THREE.Vector2(1.0 / dofW, 1.0 / dofH));
      this.dofMatV = makeDofPass('y', this.rtDofA.texture, new THREE.Vector2(1.0 / dofW, 1.0 / dofH));
    }

    // Pasada 5: FXAA subpixel + DoF gaussiano enfocado en lirio + Black Pro-Mist ultra-difuso + ACES Filmic + sRGB
    this.compMat = new THREE.ShaderMaterial({
      uniforms: {
        tBase: { value: this.rtScene.texture },
        tMistMed: { value: this.rtBlurB.texture },
        tMistWide: { value: this.rtBlurD.texture },
        tDofBlur: { value: this.rtDofB ? this.rtDofB.texture : this.rtScene.texture },
        tDofDepth: { value: this.rtDofDepth ? this.rtDofDepth.depthTexture : this.rtScene.texture },
        uTexelBase: { value: new THREE.Vector2(1.0 / rtW, 1.0 / rtH) },
        uTexelDof: { value: new THREE.Vector2(1.0 / dofW, 1.0 / dofH) },
        uDayFactor: { value: 0.0 },
        uNear: this.dofUniforms.uNear,
        uFar: this.dofUniforms.uFar,
        uFocusDist: this.dofUniforms.uFocusDist,
        uFocalRange: this.dofUniforms.uFocalRange,
        uDofMaxDist: this.dofUniforms.uDofMaxDist,
        uDofEnabled: this.dofUniforms.uDofEnabled
      },
      vertexShader: blurVert,
      fragmentShader: `
        uniform sampler2D tBase;
        uniform sampler2D tMistMed;
        uniform sampler2D tMistWide;
        uniform sampler2D tDofBlur;
        uniform sampler2D tDofDepth;
        uniform vec2 uTexelBase;
        uniform vec2 uTexelDof;
        uniform float uDayFactor;
        uniform float uDofEnabled;
        varying vec2 vUv;
        ${dofCommonGLSL}

        float luma(vec3 c) {
          return dot(c, vec3(0.299, 0.587, 0.114));
        }

        vec3 sampleFXAA(sampler2D tex, vec2 uv, vec2 px) {
          vec3 rgbM  = texture2D(tex, uv).rgb;
          vec3 rgbNW = texture2D(tex, uv + vec2(-1.0, -1.0) * px).rgb;
          vec3 rgbNE = texture2D(tex, uv + vec2( 1.0, -1.0) * px).rgb;
          vec3 rgbSW = texture2D(tex, uv + vec2(-1.0,  1.0) * px).rgb;
          vec3 rgbSE = texture2D(tex, uv + vec2( 1.0,  1.0) * px).rgb;

          float lumaNW = luma(rgbNW);
          float lumaNE = luma(rgbNE);
          float lumaSW = luma(rgbSW);
          float lumaSE = luma(rgbSE);
          float lumaM  = luma(rgbM);

          float lumaMin = min(lumaM, min(min(lumaNW, lumaNE), min(lumaSW, lumaSE)));
          float lumaMax = max(lumaM, max(max(lumaNW, lumaNE), max(lumaSW, lumaSE)));
          if ((lumaMax - lumaMin) < max(0.0312, lumaMax * 0.125)) return rgbM;

          vec2 dir;
          dir.x = -((lumaNW + lumaNE) - (lumaSW + lumaSE));
          dir.y =  ((lumaNW + lumaSW) - (lumaNE + lumaSE));
          float dirReduce = max((lumaNW + lumaNE + lumaSW + lumaSE) * 0.03125, 0.0078125);
          float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
          dir = clamp(dir * rcpDirMin, vec2(-8.0), vec2(8.0)) * px;

          vec3 rgbA = 0.5 * (
            texture2D(tex, uv + dir * (1.0 / 3.0 - 0.5)).rgb +
            texture2D(tex, uv + dir * (2.0 / 3.0 - 0.5)).rgb
          );
          vec3 rgbB = rgbA * 0.5 + 0.25 * (
            texture2D(tex, uv + dir * -0.5).rgb +
            texture2D(tex, uv + dir *  0.5).rgb
          );
          float lumaB = luma(rgbB);
          return (lumaB < lumaMin || lumaB > lumaMax) ? rgbA : rgbB;
        }

        void main() {
          vec3 base = sampleFXAA(tBase, vUv, uTexelBase);
          if (!(base.r >= 0.0 && base.g >= 0.0 && base.b >= 0.0)) base = vec3(0.0);
          base = clamp(base, vec3(0.0), vec3(8.0));

          if (uDofEnabled > 0.5) {
            float c0 = computeCoC(tDofDepth, vUv);
            float dofMix = smoothstep(0.06, 0.72, c0) * mix(0.86, 0.94, uDayFactor);
            vec3 dofCol = texture2D(tDofBlur, vUv).rgb;
            if (dofCol.r >= 0.0 && dofCol.g >= 0.0 && dofCol.b >= 0.0) {
              base = mix(base, clamp(dofCol, vec3(0.0), vec3(8.0)), dofMix);
            }
          }

          vec3 mistMed = texture2D(tMistMed, vUv).rgb;
          vec3 mistWide = texture2D(tMistWide, vUv).rgb;
          if (!(mistMed.r >= 0.0 && mistMed.g >= 0.0 && mistMed.b >= 0.0)) mistMed = vec3(0.0);
          if (!(mistWide.r >= 0.0 && mistWide.g >= 0.0 && mistWide.b >= 0.0)) mistWide = vec3(0.0);
          mistMed = clamp(mistMed, vec3(0.0), vec3(8.0));
          mistWide = clamp(mistWide, vec3(0.0), vec3(8.0));

          // Velo óptico amplio dominado por la octava lejana (0.09x) para difusión atmosférica real
          vec3 halation = mistMed * 0.28 + mistWide * 0.72;
          float mistGain = mix(0.46, 0.36, uDayFactor);

          // Levantamiento sutil de negros estilo filtro Black Mist sin perder profundidad nocturna
          float baseLum = dot(base, vec3(0.299, 0.587, 0.114));
          float shadowLiftMask = 1.0 - smoothstep(0.0, 0.18, baseLum);
          vec3 liftTint = mix(vec3(0.008, 0.012, 0.022), vec3(0.018, 0.022, 0.014), uDayFactor);
          base = mix(base, base + liftTint, shadowLiftMask * 0.45);

          // Mezcla óptica tipo screen suave para evitar recortes en pétalos claros
          vec3 bloom = halation * mistGain;
          vec3 outLinear = base + bloom * (1.0 / (1.0 + base * 0.72));

          gl_FragColor = vec4(outLinear, 1.0);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }
      `,
      transparent: false,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false
    });

    this.postScene = new THREE.Scene();
    this.postQuad = new THREE.Mesh(quadGeo, this.blurMatH);
    this.postScene.add(this.postQuad);
  }

  initStudioEnvironment() {
    if (!THREE.PMREMGenerator) return;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x9fb484);

    // Cielo superior diurno suave
    const skyLight = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshBasicMaterial({ color: 0xf4f9ff, side: THREE.DoubleSide })
    );
    skyLight.position.set(2.5, 3.5, 8);
    skyLight.lookAt(0, 0, 0);
    envScene.add(skyLight);

    // Luz lateral atmosférica suave
    const sideWindow = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff3de, side: THREE.DoubleSide })
    );
    sideWindow.position.set(-7, 2, 4);
    sideWindow.lookAt(0, 0, 0);
    envScene.add(sideWindow);

    // Rebote natural del césped inferior
    const floorBounce = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 16),
      new THREE.MeshBasicMaterial({ color: 0x3b5221, side: THREE.DoubleSide })
    );
    floorBounce.position.set(0, 0, -6);
    envScene.add(floorBounce);

    const rt = pmrem.fromScene(envScene, 0.05);
    this.scene.environment = rt.texture;
    pmrem.dispose();
  }

  handleResize() {
    if (!this.container) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (!width || !height) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.updateCameraAngle(this.bloomProgress || 0);

    if (this.rtScene) {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const rtW = Math.max(4, Math.floor(width * dpr));
      const rtH = Math.max(4, Math.floor(height * dpr));
      const blurW1 = Math.max(4, Math.floor(rtW * 0.25));
      const blurH1 = Math.max(4, Math.floor(rtH * 0.25));
      const blurW2 = Math.max(4, Math.floor(rtW * 0.09));
      const blurH2 = Math.max(4, Math.floor(rtH * 0.09));

      this.rtScene.setSize(rtW, rtH);
      this.rtBlurA.setSize(blurW1, blurH1);
      this.rtBlurB.setSize(blurW1, blurH1);
      this.rtBlurC.setSize(blurW2, blurH2);
      this.rtBlurD.setSize(blurW2, blurH2);

      this.blurMatH.uniforms.uTexel.value.set(1.0 / rtW, 1.0 / rtH);
      this.blurMatV.uniforms.uTexel.value.set(1.0 / blurW1, 1.0 / blurH1);
      this.blurMatH2.uniforms.uTexel.value.set(1.0 / blurW2, 1.0 / blurH2);
      this.blurMatV2.uniforms.uTexel.value.set(1.0 / blurW2, 1.0 / blurH2);
      if (this.compMat && this.compMat.uniforms.uTexelBase) {
        this.compMat.uniforms.uTexelBase.value.set(1.0 / rtW, 1.0 / rtH);
      }

      if (this.rtLeafBg) {
        const blurWLeaf = Math.max(4, Math.floor(rtW * 0.16));
        const blurHLeaf = Math.max(4, Math.floor(rtH * 0.16));
        this.rtLeafBg.setSize(blurWLeaf, blurHLeaf);
        this.rtLeafA.setSize(blurWLeaf, blurHLeaf);
        this.rtLeafB.setSize(blurWLeaf, blurHLeaf);
        this.leafBlurH.uniforms.uTexel.value.set(1.65 / blurWLeaf, 1.65 / blurHLeaf);
        this.leafBlurV.uniforms.uTexel.value.set(1.65 / blurWLeaf, 1.65 / blurHLeaf);
        if (this.renderResolution) this.renderResolution.set(rtW, rtH);
      }

      if (this.rtDofDepth) {
        const dofW = Math.max(4, Math.floor(rtW * 0.34));
        const dofH = Math.max(4, Math.floor(rtH * 0.34));
        this.rtDofDepth.setSize(dofW, dofH);
        this.rtDofA.setSize(dofW, dofH);
        this.rtDofB.setSize(dofW, dofH);
        if (this.dofDownMat) this.dofDownMat.uniforms.uTexelBase.value.set(1.0 / rtW, 1.0 / rtH);
        if (this.dofMatH) this.dofMatH.uniforms.uTexel.value.set(1.0 / dofW, 1.0 / dofH);
        if (this.dofMatV) this.dofMatV.uniforms.uTexel.value.set(1.0 / dofW, 1.0 / dofH);
        if (this.compMat && this.compMat.uniforms.uTexelDof) {
          this.compMat.uniforms.uTexelDof.value.set(1.0 / dofW, 1.0 / dofH);
        }
      }
    }
  }

  sampleWidthProfile(profile, v) {
    if (!profile || profile.length === 0) {
      return Math.sin(Math.PI * Math.pow(v, 0.72)) * 0.85;
    }
    const scaled = v * (profile.length - 1);
    const idx = Math.min(profile.length - 2, Math.floor(scaled));
    const frac = scaled - idx;
    return profile[idx] * (1 - frac) + profile[idx + 1] * frac;
  }

  getGroundHeight(x, y) {
    const r = Math.hypot(x, y);
    const centerFlat = this.smoothstep(1.35, 4.8, r);
    const hill =
      0.24 * Math.sin(x * 0.24 + 0.4) * Math.cos(y * 0.21 - 0.3) +
      0.13 * Math.sin((x - y) * 0.42 + 1.1) +
      0.06 * Math.cos(x * 0.78 + y * 0.65);
    return hill * centerFlat;
  }

  getCloudShadowGLSL() {
    return `
      float csHash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float csNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(csHash(i), csHash(i + vec2(1.0, 0.0)), f.x),
          mix(csHash(i + vec2(0.0, 1.0)), csHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float sampleCloudShadow(vec2 worldXY, float worldZ, float t, float dayF) {
        vec2 sunProj = mix(vec2(-0.32, -0.40), vec2(0.38, 0.26), dayF);
        vec2 p = (worldXY + sunProj * (worldZ + 5.42) * 0.48) * 0.085;
        vec2 drift = vec2(t * 0.042 + 2.35, t * 0.024 + 1.15);
        float c1 = csNoise(p + drift);
        float c2 = csNoise(p * 2.15 + drift * 1.35 + vec2(4.2, 7.1));
        float c3 = csNoise(p * 4.40 - drift * 0.80 + vec2(11.3, 2.7));
        float density = c1 * 0.56 + c2 * 0.30 + c3 * 0.14;
        float shade = smoothstep(0.42, 0.58, 1.0 - density);
        return mix(1.0, mix(0.44, 0.33, dayF), shade * 0.88);
      }
    `;
  }

  injectCloudShadowIntoShader(shader) {
    shader.uniforms.uCloudTime = this.cloudTimeUniform;
    shader.uniforms.uCloudDay = this.dayUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCloudWorldPos;`
      )
      .replace(
        '#include <project_vertex>',
        `vec4 cWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          cWp = instanceMatrix * cWp;
        #endif
        vCloudWorldPos = (modelMatrix * cWp).xyz;
        #include <project_vertex>`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uCloudTime;
        uniform float uCloudDay;
        varying vec3 vCloudWorldPos;
        ${this.getCloudShadowGLSL()}`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        float cloudVis = sampleCloudShadow(vCloudWorldPos.xy, vCloudWorldPos.z, uCloudTime, uCloudDay);
        reflectedLight.directDiffuse *= cloudVis;
        reflectedLight.directSpecular *= cloudVis;`
      );
  }

  attachCloudShadow(mat) {
    mat.onBeforeCompile = (shader) => {
      this.injectCloudShadowIntoShader(shader);
    };
    return mat;
  }

  createPetalMaterial(petal) {
    const texSrc = (window.PETAL_TEXTURES && window.PETAL_TEXTURES[petal.id]) || petal.petalImage;
    const loader = new THREE.TextureLoader();
    const texture = loader.load(texSrc);
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = 4;

    // Base científica: células papilares cónicas + alphaToCoverage con MSAA para bordes aterciopelados sin aliasing
    const hasA2C = Boolean(this.renderer && this.renderer.capabilities.isWebGL2);
    const mat = new THREE.MeshPhysicalMaterial({
      map: texture,
      bumpMap: texture,
      bumpScale: 0.020,
      transparent: false,
      alphaTest: hasA2C ? 0.22 : 0.30,
      alphaToCoverage: hasA2C,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.0,
      clearcoat: 0.04,
      clearcoatRoughness: 0.65,
      envMapIntensity: 0.58
    });

    const hoverUniform = { value: 0.0 };
    mat.userData.hoverUniform = hoverUniform;
    if (this.envMaterialEntries) {
      this.envMaterialEntries.push({ mat, nightEnv: 0.03, dayEnv: 0.58 });
    }

    // Shader custom: oclusión en garganta + dispersión en mesófilo + aura blanco-azulada en hover + dorso abaxial
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uHover = hoverUniform;
      shader.uniforms.uDayFactor = this.dayUniform || { value: 0.0 };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float aUNorm;
          attribute float aVNorm;
          varying float vUNorm;
          varying float vVNorm;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vUNorm = aUNorm;
          vVNorm = aVNorm;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uHover;
          uniform float uDayFactor;
          varying float vUNorm;
          varying float vVNorm;`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          // Descontaminar halo oscuro del PNG en los bordes semi-transparentes antes del alphaTest/alphaToCoverage
          if (diffuseColor.a < 0.82) {
            vec3 cleanEdge = vec3(0.84, 0.80, 0.78);
            diffuseColor.rgb = mix(cleanEdge, max(diffuseColor.rgb, cleanEdge * 0.88), smoothstep(0.20, 0.82, diffuseColor.a));
          }
          if (gl_FrontFacing) {
            // Oclusión ambiental cálida en la profundidad del embudo central
            float throatAO = mix(0.50, 1.0, smoothstep(0.0, 0.34, vVNorm));
            diffuseColor.rgb *= throatAO;
          } else {
            // Cara exterior abaxial real de Stargazer: quilla verde-oliva prominente, rubor rosa-carmesí central y ranura de costura en bordes
            float centerFlush = exp(-(vUNorm * vUNorm) / 0.28) * smoothstep(0.06, 0.38, vVNorm) * (1.0 - smoothstep(0.86, 1.0, vVNorm));
            vec3 outerCream = vec3(0.77, 0.73, 0.67);
            vec3 outerRose = vec3(0.70, 0.18, 0.30);
            vec3 paleOuter = mix(outerCream, outerRose, centerFlush * 0.74);
            float keelMask = exp(-(vUNorm * vUNorm) / 0.036);
            float baseGreen = 1.0 - smoothstep(0.06, 0.44, vVNorm);
            float tipGreen = smoothstep(0.88, 1.0, vVNorm) * 0.55;
            vec3 keelGreen = mix(vec3(0.22, 0.36, 0.09), vec3(0.08, 0.18, 0.035), max(baseGreen, tipGreen * 0.5));
            // Sombra sutil en los pliegues laterales donde se imbrican los tépalos del capullo
            float seamShadow = mix(1.0, 0.80, smoothstep(0.74, 1.0, abs(vUNorm)) * smoothstep(0.08, 0.40, vVNorm));
            diffuseColor.rgb = mix(paleOuter, keelGreen, clamp(keelMask * (0.58 + 0.42 * baseGreen) + baseGreen * 0.62, 0.0, 0.94)) * seamShadow;
          }`
        )
        .replace(
          '#include <dithering_fragment>',
          `// Dispersión difusa interna cálida en el mesófilo (atenuada de noche para no iluminar el capullo)
          float mesophyllGlow = smoothstep(0.25, 0.95, abs(vUNorm)) * smoothstep(0.15, 0.9, vVNorm);
          gl_FragColor.rgb += vec3(0.055, 0.015, 0.025) * mesophyllGlow * 0.38 * uDayFactor;

          // El pétalo es la fuente de luz: solo un sutil brillo limpio en su borde al elevarse, sin teñir el pétalo de azul
          if (uHover > 0.001) {
            float rim = smoothstep(0.55, 0.98, abs(vUNorm)) * 0.65 + smoothstep(0.70, 1.0, vVNorm) * 0.35;
            gl_FragColor.rgb += vec3(0.045, 0.055, 0.07) * uHover * (0.20 + 0.80 * rim);
          }
          #include <dithering_fragment>`
        );
      this.injectCloudShadowIntoShader(shader);
    };

    return mat;
  }

  createPetalAuraMesh(petal) {
    const geo = new THREE.PlaneGeometry(1, 1, 10, 16);
    const uHover = { value: 0.0 };
    const mat = new THREE.ShaderMaterial({
      uniforms: { uHover },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uHover;
        varying vec2 vUv;
        void main() {
          float dx = (vUv.x - 0.5) * 2.0;
          float dy = (vUv.y - 0.48) * 1.95;
          float dist = sqrt(dx * dx + dy * dy);
          float falloff = exp(-(dist * dist) * 2.15) * smoothstep(1.0, 0.14, dist);
          falloff *= smoothstep(0.06, 0.28, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
          float alpha = falloff * uHover * 0.76;
          vec3 auraCol = mix(vec3(0.46, 0.78, 1.0), vec3(0.88, 0.96, 1.0), falloff);
          gl_FragColor = vec4(auraCol * alpha, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.renderOrder = 2;
    mesh.userData = { uHover, petal };
    return mesh;
  }

  buildPetalGeometry(petal) {
    const su = this.SEGS_U;
    const sv = this.SEGS_V;
    const vertCount = (su + 1) * (sv + 1);

    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const aUNorm = new Float32Array(vertCount);
    const aVNorm = new Float32Array(vertCount);

    const profile = window.PETAL_WIDTH_PROFILES && window.PETAL_WIDTH_PROFILES[petal.id];

    for (let iv = 0; iv <= sv; iv++) {
      const v = iv / sv;
      // Mapeamos la malla directamente sobre el ancho real de la silueta del pétalo (+3% margen alpha)
      const wHalf = Math.min(1.0, Math.max(0.07, this.sampleWidthProfile(profile, v) * 1.03));

      for (let iu = 0; iu <= su; iu++) {
        const u = (iu / su) * 2 - 1; // -1 a +1
        const idx = iv * (su + 1) + iu;

        aUNorm[idx] = u;
        aVNorm[idx] = v;

        // UV exacto sobre el PNG real
        uvs[idx * 2] = 0.5 + 0.5 * u * wHalf;
        uvs[idx * 2 + 1] = v;
      }
    }

    const indices = [];
    for (let iv = 0; iv < sv; iv++) {
      for (let iu = 0; iu < su; iu++) {
        const a = iv * (su + 1) + iu;
        const b = a + 1;
        const c = a + (su + 1);
        const d = c + 1;
        indices.push(a, b, d);
        indices.push(a, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('aUNorm', new THREE.BufferAttribute(aUNorm, 1));
    geo.setAttribute('aVNorm', new THREE.BufferAttribute(aVNorm, 1));
    geo.setIndex(indices);

    // Pre-cálculo algorítmico O(1) en reposo: hornear geometría exacta y normales para capullo (p=0) y flor abierta (p=1)
    const isInner = petal.layer === 'inner';
    const thetaCenter = ((90 - petal.angle) * Math.PI) / 180;
    const cosT = Math.cos(thetaCenter);
    const sinT = Math.sin(thetaCenter);
    const sideX = sinT;
    const sideY = -cosT;

    const budPos = new Float32Array(vertCount * 3);
    const openPos = new Float32Array(vertCount * 3);
    const rowFlexZ = new Float32Array(sv + 1);
    const rowShudV18 = new Float32Array(sv + 1);
    const rowFlexLat = new Float32Array(sv + 1);
    const rowHoverZ = new Float32Array(sv + 1);
    const vertRollCoeff = new Float32Array(vertCount);
    const vertMarginMask = new Float32Array(vertCount);

    for (let iv = 0; iv <= sv; iv++) {
      const v = iv / sv;
      const wHalf = this.sampleWidthProfile(profile, v);
      const budScaleR = isInner ? 0.72 : 1.0;
      // Capullo botánico fusiforme nacido firmemente desde el cuello del toro floral (r=0.085 en v=0, sin hueco flotante)
      const budNeck = (isInner ? 0.068 : 0.092) * Math.pow(1.0 - v, 2.2);
      const budBody = (isInner ? 0.58 : 0.84) * Math.sin(Math.PI * Math.pow(v, 0.86));
      const rBud = Math.max(0.014, budNeck + budBody * budScaleR * (1.0 - 0.06 * v));
      const zBud = isInner
        ? (-0.86 + 2.86 * Math.pow(v, 0.90))
        : (-0.90 + 3.16 * Math.pow(v, 0.90));
      const sinPiV = Math.sin(Math.PI * v);
      const budMaxSector = isInner ? 1.08 : 1.24;

      // Flor abierta: uñas basales estrechas y unidas dentro del toro (-0.90 / -0.82) antes de arquear
      const rBase = isInner ? 0.055 : 0.065;
      const zBase = isInner ? -0.82 : -0.90;
      const maxLen = isInner ? 2.74 : 2.88;
      const rOpen = rBase + maxLen * Math.pow(v, 1.02);
      const throatRise = (isInner ? 1.16 : 0.94) * this.smoothstep(0.0, 0.44, v);
      const tipReflex = (isInner ? 0.56 : 0.74) * Math.pow(Math.max(0, v - 0.35) / 0.65, 1.85);
      const zOpen = zBase + throatRise - tipReflex;

      const openHalfWidth = wHalf * (isInner ? 0.95 : 0.86);
      const throatPinch = this.smoothstep(0.05, 0.38, v);
      const maxSectorHalfWidth = rOpen * Math.tan(0.68);
      const effectiveHalfW = Math.min(openHalfWidth, this.lerp(maxSectorHalfWidth, openHalfWidth, throatPinch));
      const vSq = v * v;
      const cupStrength = this.lerp(isInner ? 0.24 : 0.14, isInner ? 0.11 : 0.08, throatPinch) * (1 - 0.55 * vSq);
      const chiralFactor = 0.068 * (0.45 + 0.55 * this.smoothstep(0.0, 0.20, v)) * (1 - 0.30 * v);
      const marginAmp = Math.sin(Math.PI * Math.pow(v, 0.85));
      const rShrinkFactor = 0.04 * this.smoothstep(0.08, 0.30, v) * (1 - throatPinch);

      rowFlexZ[iv] = Math.pow(v, 1.48);
      rowShudV18[iv] = Math.pow(v, 1.8);
      rowFlexLat[iv] = Math.pow(v, 1.72);
      rowHoverZ[iv] = 0.22 * v;

      for (let iu = 0; iu <= su; iu++) {
        const u = (iu / su) * 2 - 1;
        const idx = iv * (su + 1) + iu;
        const uSq = u * u;
        const b = idx * 3;

        const phiBud = thetaCenter - u * budMaxSector;
        const keelBump = (isInner ? 0.03 : 0.14) * Math.exp(-uSq / 0.11) * sinPiV;
        const imbricateLap = (isInner ? 0.015 : 0.052) * u * (0.35 + 0.65 * sinPiV);
        const rBudVert = Math.max(0.014, rBud + keelBump + imbricateLap);
        budPos[b] = rBudVert * Math.cos(phiBud);
        budPos[b + 1] = rBudVert * Math.sin(phiBud);
        budPos[b + 2] = zBud;

        const zCup = cupStrength * uSq;
        const chiralTilt = chiralFactor * u;
        const midribGroove = -0.035 * Math.exp(-uSq / 0.05) * sinPiV;
        const mMask = Math.pow(Math.abs(u), 1.8) * marginAmp;
        const wavePhase = petal.id * 1.7 + (u > 0 ? 0.4 : -0.6);
        const marginRuffle = 0.068 * Math.sin(v * 10.5 + wavePhase) * mMask;
        const tipTwist = (petal.id % 2 === 0 ? 1 : -1) * 0.04 * u * vSq;

        const lat = u * effectiveHalfW;
        const rLocal = rOpen - rShrinkFactor * uSq;
        openPos[b] = rLocal * cosT + lat * sideX;
        openPos[b + 1] = rLocal * sinT + lat * sideY;
        openPos[b + 2] = zOpen + zCup + chiralTilt + midribGroove + marginRuffle + tipTwist;

        vertRollCoeff[idx] = u * vSq;
        vertMarginMask[idx] = mMask;
      }
    }

    positions.set(budPos);
    geo.computeVertexNormals();
    const budNorm = new Float32Array(geo.attributes.normal.array);

    positions.set(openPos);
    geo.computeVertexNormals();
    const openNorm = new Float32Array(geo.attributes.normal.array);

    return {
      geo,
      profile,
      cosT,
      sinT,
      sideX,
      sideY,
      budPos,
      budNorm,
      openPos,
      openNorm,
      rowFlexZ,
      rowShudV18,
      rowFlexLat,
      rowHoverZ,
      vertRollCoeff,
      vertMarginMask
    };
  }

  buildLily() {
    // 1. Construir tallo/receptáculo y hojas lanceoladas del lirio
    this.leafEntries = [];
    this.buildStemAndLeaves();

    // 2. Construir los 6 tépalos paramétricos y su halo difuso exterior
    this.petalsConfig.forEach((petal, idx) => {
      const prebaked = this.buildPetalGeometry(petal);
      const { geo } = prebaked;
      const mat = this.createPetalMaterial(petal);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: mat.map,
        alphaTest: 0.35
      });
      mesh.userData = { petalIndex: idx, petalId: petal.id };

      // Halo difuso exterior blanco-azulado que rodea al pétalo e ilumina suavemente su entorno
      const auraMesh = this.createPetalAuraMesh(petal);
      this.flowerHeadContent.add(auraMesh);

      this.flowerHeadContent.add(mesh);
      this.hoverAmount[petal.id] = 0;
      this.petalEntries.push({ ...prebaked, petal, idx, mesh, auraMesh, cachedPose: null });
    });

    // 3. Pistilo central (ovario + estilo + estigma trilobulado)
    this.buildPistil();

    // 4. 6 Estambres curvos en 3D con anteras
    this.buildStamens();

    // 5. Capullos hermanos laterales naciendo en el tallo
    this.buildSideBuds();

    // Inicializar en estado capullo
    this.updateGeometry(0, 0);
  }

  createLeafMaterial(leafId) {
    const texSrc = (window.LEAF_TEXTURES && window.LEAF_TEXTURES[leafId]) || `assets/leaves/hoja-${leafId}.png`;
    const loader = new THREE.TextureLoader();
    const leafTex = loader.load(texSrc);
    leafTex.encoding = THREE.sRGBEncoding;
    leafTex.anisotropy = 4;

    // Cera epicuticular satinada + transmisión difusa tipo vidrio mate + alphaToCoverage para bordes suaves
    const hasA2C = Boolean(this.renderer && this.renderer.capabilities.isWebGL2);
    const leafMat = new THREE.MeshPhysicalMaterial({
      map: leafTex,
      bumpMap: leafTex,
      bumpScale: 0.026,
      transparent: false,
      alphaTest: hasA2C ? 0.22 : 0.30,
      alphaToCoverage: hasA2C,
      side: THREE.DoubleSide,
      roughness: 0.58,
      metalness: 0.0,
      clearcoat: 0.06,
      clearcoatRoughness: 0.66,
      envMapIntensity: 0.62
    });
    if (this.envMaterialEntries) {
      this.envMaterialEntries.push({ mat: leafMat, nightEnv: 0.04, dayEnv: 0.62 });
    }

    // Transmisión óptica difusa (vidrio mate) mostrando conductos vasculares iluminados desde atrás
    leafMat.onBeforeCompile = (shader) => {
      shader.uniforms.tFrostedBg = this.frostedLeafUniform || { value: null };
      shader.uniforms.uResolution = { value: this.renderResolution || new THREE.Vector2(1280, 800) };
      shader.uniforms.uDayFactor = this.dayUniform || { value: 0.0 };

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D tFrostedBg;
          uniform vec2 uResolution;
          uniform float uDayFactor;`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          // Descontaminar borde oscuro residual de hojas recortadas
          if (diffuseColor.a < 0.82) {
            vec3 cleanLeaf = vec3(0.08, 0.16, 0.03);
            diffuseColor.rgb = mix(cleanLeaf, max(diffuseColor.rgb, cleanLeaf), smoothstep(0.20, 0.82, diffuseColor.a));
          }
          float leafLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          float veinConduit = smoothstep(0.24, 0.56, leafLum);
          // Los conductos vasculares destacan con tono verde-limón cálido frente al mesófilo más denso
          diffuseColor.rgb += vec3(0.07, 0.11, 0.025) * veinConduit * 0.48 * (0.20 + 0.80 * uDayFactor);`
        )
        .replace(
          '#include <dithering_fragment>',
          `vec2 fUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
          fUv += vNormal.xy * 0.009;
          vec3 fBg = texture2D(tFrostedBg, clamp(fUv, vec2(0.0), vec2(1.0))).rgb;
          if (!(fBg.r >= 0.0 && fBg.g >= 0.0 && fBg.b >= 0.0)) fBg = vec3(0.0);
          fBg = clamp(fBg, vec3(0.0), vec3(6.0));
          // Efecto vidrio mate: la luz detrás se difumina completamente filtrada por clorofila y conductos
          vec3 leafFilter = mix(vec3(0.42, 0.72, 0.22), vec3(0.68, 0.96, 0.30), veinConduit);
          float transAmt = mix(0.18, 0.36, veinConduit);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.36 + fBg * leafFilter, transAmt);
          #include <dithering_fragment>`
        );
      this.injectCloudShadowIntoShader(shader);
    };

    const depthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: leafTex,
      alphaTest: 0.35
    });

    return { leafMat, depthMat };
  }

  buildGrassMeadow() {
    const gz = this.groundZ;

    // 1. Suelo orgánico fotográfico de alta resolución (tierra húmeda, musgo, trébol y hojarasca sin patrón repetitivo)
    const groundSrc = window.MEADOW_GROUND_TEXTURE || 'assets/ground/suelo-pradera.jpg';
    const groundTex = new THREE.TextureLoader().load(groundSrc);
    groundTex.wrapS = THREE.RepeatWrapping;
    groundTex.wrapT = THREE.RepeatWrapping;
    groundTex.anisotropy = Math.min(8, (this.renderer && this.renderer.capabilities.getMaxAnisotropy()) || 4);

    const groundGeo = new THREE.PlaneGeometry(52, 52, 56, 56);
    const gPos = groundGeo.attributes.position;
    for (let i = 0; i < gPos.count; i++) {
      gPos.setZ(i, this.getGroundHeight(gPos.getX(i), gPos.getY(i)));
    }
    gPos.needsUpdate = true;
    groundGeo.computeVertexNormals();

    this.groundMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDayFactor: { value: 0 },
        uFogColor: { value: this.currentSkyColor },
        uGroundTint: { value: new THREE.Vector3(0.94, 1.06, 0.80) },
        tGround: { value: groundTex }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uDayFactor;
        uniform vec3 uFogColor;
        uniform vec3 uGroundTint;
        uniform sampler2D tGround;
        varying vec3 vWorldPos;

        ${this.getCloudShadowGLSL()}

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0;
          v += 0.52 * vnoise(p);
          v += 0.28 * vnoise(p * 2.13 + 7.1);
          v += 0.14 * vnoise(p * 4.47 + 13.7);
          v += 0.06 * vnoise(p * 9.11 + 29.3);
          return v;
        }

        void main() {
          vec2 p = vWorldPos.xy;
          // Muestreo dual estocástico (dos escalas rotadas) para detalle nítido sin repetición visible
          vec2 uvA = p * 0.34;
          vec2 uvB = vec2(p.x * 0.82 - p.y * 0.57, p.x * 0.57 + p.y * 0.82) * 0.27 + vec2(0.37, 0.71);
          float blendMask = smoothstep(0.24, 0.76, fbm(p * 0.35));

          vec3 texA = pow(max(texture2D(tGround, uvA).rgb, vec3(0.0001)), vec3(2.2));
          vec3 texB = pow(max(texture2D(tGround, uvB).rgb, vec3(0.0001)), vec3(2.2));
          vec3 texLin = mix(texA, texB, blendMask);

          // Sombra de nubes unificada sobre todo el prado + cielo azulado en penumbra
          float cloudVis = sampleCloudShadow(p, vWorldPos.z, uTime, uDayFactor);
          float directSun = 1.25 * cloudVis;
          vec3 skyFillGround = vec3(0.036, 0.056, 0.046);
          vec3 dayCol = texLin * (0.42 + directSun) * uGroundTint + skyFillGround * texLin * 3.5;

          // Suelo nocturno lunar frío atenuado suavemente por nubes nocturnas
          vec3 nightCol = texLin * vec3(0.24, 0.38, 0.72) * mix(0.62, 1.0, cloudVis) + vec3(0.002, 0.004, 0.010);

          vec3 lit = mix(nightCol, dayCol, uDayFactor);

          // Oclusión sutil bajo el collar del tallo
          float stemAO = mix(mix(0.32, 0.65, uDayFactor), 1.0, smoothstep(0.08, 1.5, length(p)));
          lit *= stemAO;

          // Niebla solo en horizonte lejano (ajustada para disolver el borde del plano al orbitar rasante)
          float dist = length(cameraPosition - vWorldPos);
          float fogStart = mix(15.5, 19.5, uDayFactor);
          float fogD = max(0.0, dist - fogStart) * 0.056;
          float fogAmt = 1.0 - exp(-(fogD * fogD));
          gl_FragColor = vec4(mix(lit, uFogColor, clamp(fogAmt, 0.0, 1.0)), 1.0);
        }
      `
    });
    this.groundMesh = new THREE.Mesh(groundGeo, this.groundMat);
    this.groundMesh.position.z = gz - 0.02;
    this.scene.add(this.groundMesh);

    // Plano receptor de sombra real adaptado al micro-relieve del suelo
    const shadowGeo = new THREE.PlaneGeometry(24, 24, 32, 32);
    const sPos = shadowGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      sPos.setZ(i, this.getGroundHeight(sPos.getX(i), sPos.getY(i)));
    }
    sPos.needsUpdate = true;
    shadowGeo.computeVertexNormals();
    this.shadowMat = new THREE.ShadowMaterial({ opacity: 0.56 });
    this.shadowPlane = new THREE.Mesh(shadowGeo, this.shadowMat);
    this.shadowPlane.position.z = gz + 0.005;
    this.shadowPlane.receiveShadow = true;
    this.scene.add(this.shadowPlane);

    // 2. Pradera densa de briznas de césped orgánico instanciadas (optimizadas en manojos naturales)
    const segsH = 4;
    const bladeVerts = [];
    const bladeUvs = [];
    const bladeCurvePow = [];
    const bladeFlexPow = [];
    const bladeIndices = [];

    for (let iy = 0; iy <= segsH; iy++) {
      const h = iy / segsH;
      const taper = Math.max(0.0, 1.0 - Math.pow(h, 1.38));
      const cPow = Math.pow(Math.max(h, 0.0001), 1.65);
      const fPow = Math.pow(Math.max(h, 0.0001), 1.75);
      for (let ix = 0; ix < 3; ix++) {
        const u = ix - 1; // -1 (izquierda), 0 (nervadura central), +1 (derecha)
        const halfW = u * 0.5 * taper;
        // Sección transversal en V sutil para capturar luces difusas en dos planos sin brillo plástico
        const vCrease = Math.abs(u) * 0.14 * (1.0 - h * 0.7);
        bladeVerts.push(halfW, vCrease, h);
        bladeUvs.push((u + 1) * 0.5, h);
        bladeCurvePow.push(cPow);
        bladeFlexPow.push(fPow);
      }
    }
    for (let iy = 0; iy < segsH; iy++) {
      const r0 = iy * 3;
      const r1 = (iy + 1) * 3;
      bladeIndices.push(r0, r0 + 1, r1 + 1, r0, r1 + 1, r1);
      bladeIndices.push(r0 + 1, r0 + 2, r1 + 2, r0 + 1, r1 + 2, r1 + 1);
    }

    const bladeGeo = new THREE.BufferGeometry();
    bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(bladeVerts, 3));
    bladeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bladeUvs, 2));
    bladeGeo.setAttribute('aCurvePow', new THREE.Float32BufferAttribute(bladeCurvePow, 1));
    bladeGeo.setAttribute('aFlexPow', new THREE.Float32BufferAttribute(bladeFlexPow, 1));
    bladeGeo.setIndex(bladeIndices);

    // Semilla determinista para distribución botánica en manojos (tufts)
    let seed = 133791;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const tuftCount = 960;
    const bladesPerTuft = 7;
    const instanceCount = tuftCount * bladesPerTuft;

    const aTone = new Float32Array(instanceCount);
    const aDry = new Float32Array(instanceCount);
    const aPhase = new Float32Array(instanceCount);
    const aLean = new Float32Array(instanceCount);
    const aScaleW = new Float32Array(instanceCount);
    const aScaleH = new Float32Array(instanceCount);

    const dummy = new THREE.Object3D();
    this.grassMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDayFactor: { value: 0 },
        uFogColor: { value: this.currentSkyColor },
        uGrassTint: { value: new THREE.Vector3(1.03, 1.06, 0.92) },
        uSunDir: { value: new THREE.Vector3(5.4, 3.6, 11.4).normalize() },
        uMoonDir: { value: new THREE.Vector3(-0.38, -0.45, 0.80).normalize() }
      },
      vertexShader: `
        attribute float aTone;
        attribute float aDry;
        attribute float aPhase;
        attribute float aLean;
        attribute float aScaleW;
        attribute float aScaleH;
        attribute float aCurvePow;
        attribute float aFlexPow;

        uniform float uTime;

        varying vec2 vUv;
        varying float vH;
        varying float vTone;
        varying float vDry;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;

        float gHash(float n) {
          return fract(sin(n * 127.1 + 311.7) * 43758.5453123);
        }
        float gNoise(float x) {
          float i = floor(x);
          float f = fract(x);
          float u = f * f * (3.0 - 2.0 * f);
          return mix(gHash(i), gHash(i + 1.0), u);
        }

        void main() {
          vUv = uv;
          float h = max(uv.y, 0.0001);
          vH = h;
          vTone = aTone;
          vDry = aDry;

          vec3 local = position;
          local.x *= aScaleW;
          local.y *= aScaleW;
          local.z *= aScaleH;

          // Curvatura parabólica natural de cada brizna hacia afuera (prehorneada sin pow por vértice)
          float curve = aCurvePow * aLean * aScaleH;
          local.y += curve;
          local.z -= curve * curve * 0.22;

          #ifdef USE_INSTANCING
            vec4 worldBase = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            vec4 worldPos4 = modelMatrix * instanceMatrix * vec4(local, 1.0);
          #else
            vec4 worldBase = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            vec4 worldPos4 = modelMatrix * vec4(local, 1.0);
          #endif

          // Brisa suave intermitente con pequeñas ráfagas abruptas (intensidad moderada y natural)
          vec2 wp = worldBase.xy;
          float front = uTime * 0.82 - (wp.x * 0.42 + wp.y * 0.34);
          float macroG = 0.56 * gNoise(front * 0.90 + aPhase * 0.35) + 0.44 * gNoise(front * 2.25 + 11.3 + aPhase * 0.85);
          float burstG = smoothstep(0.38, 0.88, macroG);
          burstG = burstG * burstG * 0.68;
          float tremor = burstG * (gNoise(uTime * 5.8 + aPhase * 17.3 + wp.x) - 0.5) * 0.085;
          float crossTurb = (0.15 + 0.85 * burstG) * (gNoise(uTime * 3.8 + aPhase * 23.1 - wp.y) - 0.5) * 0.065;

          float windStr = 0.02 + burstG * 0.22 + tremor;
          float flex = aFlexPow * aScaleH;
          float wx = windStr * 0.88 * flex;
          float wy = (windStr * 0.42 + crossTurb) * flex;

          worldPos4.x += wx;
          worldPos4.y += wy;
          // Conservación aproximada de longitud del arco al doblarse con el viento
          worldPos4.z -= (wx * wx + wy * wy) * 0.26;

          vWorldPos = worldPos4.xyz;

          // Normal real rotada por instanceMatrix con guardia contra vector cero
          float edgeTilt = (uv.x - 0.5) * 0.68;
          vec3 localN = normalize(vec3(edgeTilt, -0.42 - h * 0.38, 0.86));
          vec3 instN = localN;
          #ifdef USE_INSTANCING
            instN = normalize((instanceMatrix * vec4(localN, 0.0)).xyz + vec3(0.0, 0.0, 0.0001));
          #endif
          vWorldNormal = normalize((modelMatrix * vec4(instN + vec3(-wx * 0.22, -wy * 0.22, 0.0), 0.0)).xyz + vec3(0.0, 0.0, 0.0001));

          gl_Position = projectionMatrix * viewMatrix * worldPos4;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uDayFactor;
        uniform vec3 uFogColor;
        uniform vec3 uGrassTint;
        uniform vec3 uSunDir;
        uniform vec3 uMoonDir;

        varying vec2 vUv;
        varying float vH;
        varying float vTone;
        varying float vDry;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;

        ${this.getCloudShadowGLSL()}

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          vec3 N = normalize(vWorldNormal + vec3(0.0, 0.0, 0.0001));
          if (!gl_FrontFacing) N = -N;
          vec3 V = normalize((cameraPosition - vWorldPos) + vec3(0.0, 0.0, 0.0001));

          // Espectro botánico real: sin verdes neón ni plástico uniforme
          vec3 meadowDeep = vec3(0.025, 0.044, 0.008);
          vec3 oliveClover = vec3(0.095, 0.168, 0.028);
          vec3 sageFescue = vec3(0.068, 0.142, 0.038);
          vec3 strawDry = vec3(0.235, 0.172, 0.052);

          vec3 bladeBase = mix(oliveClover, sageFescue, vTone);
          bladeBase = mix(bladeBase, vec3(0.145, 0.225, 0.042), smoothstep(0.25, 1.0, vH) * 0.45);
          // Puntas ocasionales ligeramente tostadas/secas rompen el aspecto sintético
          float tipDryMask = smoothstep(0.35, 1.0, vH) * vDry;
          bladeBase = mix(bladeBase, strawDry, tipDryMask);

          // Nervaduras fibrosas paralelas longitudinales en la cutícula vegetal
          float ribs = 0.89 + 0.11 * sin(vUv.x * 28.0);
          bladeBase *= ribs;

          // Oclusión en raíz (más aireada bajo luz de día, profunda en noche)
          float rootAO = mix(mix(0.18, 0.48, uDayFactor), 1.0, smoothstep(0.0, 0.64, vH));
          bladeBase = mix(meadowDeep * mix(0.40, 1.25, uDayFactor), bladeBase, rootAO);

          // Iluminación solar diurna natural modulada por el paso lento de nubes reales + relleno de cielo
          float ndlSun = max(0.0, dot(N, uSunDir));
          float wrapSun = pow(clamp(dot(N, uSunDir) * 0.52 + 0.48, 0.0001, 1.0), 1.28);
          float cloudVis = sampleCloudShadow(vWorldPos.xy, vWorldPos.z, uTime, uDayFactor);
          float backLit = pow(clamp(dot(V, -uSunDir) * 0.5 + 0.5, 0.0001, 1.0), 2.2) * smoothstep(0.20, 1.0, vH);

          vec3 skyFillDay = vec3(0.036, 0.060, 0.028) * rootAO;
          vec3 dayLit = bladeBase * (0.72 + (1.02 * wrapSun + 0.68 * ndlSun) * cloudVis) * uGrassTint + skyFillDay;
          dayLit += vec3(0.25, 0.34, 0.05) * backLit * cloudVis * (1.0 - vDry * 0.65) * uGrassTint;

          // Sombra suave bajo la corola y tallo del lirio
          float flowerShadow = mix(0.72, 1.0, smoothstep(0.18, 2.35, length(vWorldPos.xy)));
          dayLit *= flowerShadow;

          // Iluminación nocturna (luz lunar plateada-azul en los bordes y sombra índigo profunda)
          float wrapMoon = pow(clamp(dot(N, uMoonDir) * 0.5 + 0.5, 0.0001, 1.0), 1.6);
          float fres = clamp(1.0 - abs(dot(N, V)), 0.0001, 1.0);
          float moonRim = pow(fres, 2.2) * smoothstep(0.28, 1.0, vH);
          float nightCloud = mix(0.62, 1.0, cloudVis);
          vec3 nightLit = bladeBase * vec3(0.16, 0.28, 0.54) * (0.42 + 0.95 * wrapMoon * nightCloud);
          nightLit += vec3(0.055, 0.095, 0.19) * moonRim * (0.55 + 0.45 * vTone) * nightCloud;
          nightLit *= mix(0.65, 1.0, flowerShadow);

          vec3 finalCol = mix(nightLit, dayLit, uDayFactor);

          float dist = length(cameraPosition - vWorldPos);
          float fogStart = mix(15.5, 19.5, uDayFactor);
          float fogD = max(0.0, dist - fogStart) * 0.056;
          float fogAmt = 1.0 - exp(-(fogD * fogD));
          gl_FragColor = vec4(mix(finalCol, uFogColor, clamp(fogAmt, 0.0, 1.0)), 1.0);
        }
      `,
      side: THREE.DoubleSide
    });

    this.grassMesh = new THREE.InstancedMesh(bladeGeo, this.grassMat, instanceCount);

    // Depth material personalizado para que cada brizna móvil proyecte sombra real sobre el suelo
    this.grassDepthTime = { value: 0 };
    const grassDepthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      side: THREE.DoubleSide
    });
    grassDepthMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.grassDepthTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float aPhase;
          attribute float aLean;
          attribute float aScaleW;
          attribute float aScaleH;
          attribute float aCurvePow;
          attribute float aFlexPow;
          uniform float uTime;
          float gdHash(float n) {
            return fract(sin(n * 127.1 + 311.7) * 43758.5453123);
          }
          float gdNoise(float x) {
            float i = floor(x);
            float f = fract(x);
            float u = f * f * (3.0 - 2.0 * f);
            return mix(gdHash(i), gdHash(i + 1.0), u);
          }`
        )
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed = vec3(position);
          transformed.x *= aScaleW;
          transformed.y *= aScaleW;
          transformed.z *= aScaleH;
          float curveD = aCurvePow * aLean * aScaleH;
          transformed.y += curveD;
          transformed.z -= curveD * curveD * 0.22;`
        )
        .replace(
          '#include <project_vertex>',
          `vec4 mvPosition = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            vec4 worldBaseD = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            mvPosition = instanceMatrix * mvPosition;
          #else
            vec4 worldBaseD = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          #endif
          vec2 wpD = worldBaseD.xy;
          float frontD = uTime * 0.82 - (wpD.x * 0.42 + wpD.y * 0.34);
          float macroD = 0.56 * gdNoise(frontD * 0.90 + aPhase * 0.35) + 0.44 * gdNoise(frontD * 2.25 + 11.3 + aPhase * 0.85);
          float burstD = smoothstep(0.38, 0.88, macroD);
          burstD = burstD * burstD * 0.68;
          float tremorD = burstD * (gdNoise(uTime * 5.8 + aPhase * 17.3 + wpD.x) - 0.5) * 0.085;
          float crossTurbD = (0.15 + 0.85 * burstD) * (gdNoise(uTime * 3.8 + aPhase * 23.1 - wpD.y) - 0.5) * 0.065;
          float windStrD = 0.02 + burstD * 0.22 + tremorD;
          float flexD = aFlexPow * aScaleH;
          float wxD = windStrD * 0.88 * flexD;
          float wyD = (windStrD * 0.42 + crossTurbD) * flexD;
          vec4 worldMoved = modelMatrix * mvPosition;
          worldMoved.x += wxD;
          worldMoved.y += wyD;
          worldMoved.z -= (wxD * wxD + wyD * wyD) * 0.26;
          mvPosition = viewMatrix * worldMoved;
          gl_Position = projectionMatrix * mvPosition;`
        );
    };

    let idx = 0;
    for (let t = 0; t < tuftCount; t++) {
      // Primeros 38 manojos abrazan suavemente la base del tallo; el resto cubre primer plano y horizonte
      let tx, ty;
      if (t < 38) {
        const ang = (t / 38) * Math.PI * 2 + rand() * 0.25;
        const rad = 0.11 + rand() * 0.36;
        tx = 0.08 + Math.cos(ang) * rad;
        ty = -0.20 + Math.sin(ang) * rad;
      } else if (t < tuftCount * 0.70) {
        const ang = rand() * Math.PI * 2;
        const rad = 0.32 + Math.pow(rand(), 0.70) * 9.5;
        tx = Math.cos(ang) * rad;
        ty = Math.sin(ang) * rad;
      } else {
        tx = (rand() - 0.5) * 32.0;
        ty = (rand() - 0.5) * 32.0;
        if (Math.hypot(tx, ty) < 0.32) tx += 0.45;
      }

      const clumpTone = rand();
      const distCenter = Math.hypot(tx, ty);
      const isOuterReed = distCenter > 3.9 && rand() < 0.24;
      const isGroundMatClump = !isOuterReed && rand() < 0.36;
      const clumpHeight = isOuterReed
        ? (1.75 + rand() * 0.95)
        : (isGroundMatClump ? (0.48 + rand() * 0.42) : (0.85 + rand() * 0.72));

      for (let b = 0; b < bladesPerTuft; b++) {
        const jAng = rand() * Math.PI * 2;
        const jRad = rand() * (isOuterReed ? 0.18 : 0.13);
        const bx = tx + Math.cos(jAng) * jRad;
        const by = ty + Math.sin(jAng) * jRad;
        dummy.position.set(bx, by, gz + this.getGroundHeight(bx, by));
        dummy.rotation.set(0, 0, rand() * Math.PI * 2);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        this.grassMesh.setMatrixAt(idx, dummy.matrix);

        aTone[idx] = Math.min(1, Math.max(0, clumpTone + (rand() - 0.5) * 0.25));
        aDry[idx] = rand() < 0.14 ? 0.55 + rand() * 0.45 : rand() * 0.14;
        aPhase[idx] = rand();
        aLean[idx] = isOuterReed ? (0.34 + rand() * 0.35) : (isGroundMatClump ? (0.52 + rand() * 0.42) : (0.26 + rand() * 0.38));
        aScaleW[idx] = isOuterReed ? (0.080 + rand() * 0.048) : (0.072 + rand() * 0.048);
        aScaleH[idx] = (0.80 + rand() * 0.70) * clumpHeight;
        idx++;
      }
    }

    bladeGeo.setAttribute('aTone', new THREE.InstancedBufferAttribute(aTone, 1));
    bladeGeo.setAttribute('aDry', new THREE.InstancedBufferAttribute(aDry, 1));
    bladeGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(aPhase, 1));
    bladeGeo.setAttribute('aLean', new THREE.InstancedBufferAttribute(aLean, 1));
    bladeGeo.setAttribute('aScaleW', new THREE.InstancedBufferAttribute(aScaleW, 1));
    bladeGeo.setAttribute('aScaleH', new THREE.InstancedBufferAttribute(aScaleH, 1));

    this.grassMesh.instanceMatrix.needsUpdate = true;
    this.grassMesh.castShadow = true;
    this.grassMesh.customDepthMaterial = grassDepthMat;
    this.grassMesh.frustumCulled = false;
    this.scene.add(this.grassMesh);

    // 3. Arbusto parcial de jardín en bordes traseros/laterales con ramas y follaje instanciado
    this.buildGardenShrub();

    // 4. Partículas sutiles nocturnas (luciérnagas/rocío lunar visibles solo de noche)
    this.buildNightMotes();
  }

  buildGardenShrub() {
    const gz = this.groundZ;
    this.shrubGroup = new THREE.Group();
    this.scene.add(this.shrubGroup);

    // Ramas leñosas arqueadas de borde de jardín
    const branchMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b4827,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.35
    });
    if (this.envMaterialEntries) {
      this.envMaterialEntries.push({ mat: branchMat, nightEnv: 0.03, dayEnv: 0.35 });
    }
    this.attachCloudShadow(branchMat);

    const clusters = [
      // Arbusto parcial superior izquierdo (enmarca sin invadir pétalos)
      { bx: -5.3, by: 3.8, inwardX: 2.35, inwardY: -1.85, maxH: 4.35, stems: 4, leafCount: 115 },
      // Arbusto parcial derecho medio-fondo
      { bx: 5.4, by: 2.7, inwardX: -2.15, inwardY: -1.55, maxH: 3.90, stems: 4, leafCount: 105 },
      // Brote bajo primer plano esquina inferior izquierda (desenfocado por DoF macro)
      { bx: -5.7, by: -3.5, inwardX: 2.05, inwardY: 1.05, maxH: 2.45, stems: 2, leafCount: 55 }
    ];

    let sSeed = 948271;
    const sRand = () => {
      sSeed = (sSeed * 1664525 + 1013904223) >>> 0;
      return sSeed / 4294967296;
    };

    const leafSpawns = [];

    clusters.forEach((cl) => {
      const baseZ = gz + this.getGroundHeight(cl.bx, cl.by) - 0.12;
      for (let s = 0; s < cl.stems; s++) {
        const spread = (s / Math.max(1, cl.stems - 1)) - 0.5;
        const ox = cl.bx + (sRand() - 0.5) * 1.1;
        const oy = cl.by + spread * 1.65;
        const oz = gz + this.getGroundHeight(ox, oy) - 0.14;
        const tipX = ox + cl.inwardX * (0.45 + sRand() * 0.55) + (sRand() - 0.5) * 0.8;
        const tipY = oy + cl.inwardY * (0.45 + sRand() * 0.55) + spread * 0.7;
        const tipZ = baseZ + cl.maxH * (0.62 + sRand() * 0.38);

        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(ox, oy, oz),
          new THREE.Vector3(this.lerp(ox, tipX, 0.36), this.lerp(oy, tipY, 0.34), this.lerp(oz, tipZ, 0.44)),
          new THREE.Vector3(this.lerp(ox, tipX, 0.72), this.lerp(oy, tipY, 0.72), this.lerp(oz, tipZ, 0.82) + 0.15),
          new THREE.Vector3(tipX, tipY, tipZ)
        ]);

        const stemGeo = new THREE.TubeGeometry(curve, 12, 0.048, 7, false);
        const stMesh = new THREE.Mesh(stemGeo, branchMat);
        stMesh.castShadow = true;
        stMesh.receiveShadow = true;
        this.shrubGroup.add(stMesh);

        // Repartir ramilletes de hojas a lo largo de la mitad superior de cada rama
        const leavesOnStem = Math.round(cl.leafCount / cl.stems);
        for (let l = 0; l < leavesOnStem; l++) {
          const t = 0.24 + 0.76 * (l / Math.max(1, leavesOnStem - 1)) + (sRand() - 0.5) * 0.06;
          const pt = curve.getPointAt(Math.min(1, Math.max(0.15, t)));
          const yaw = sRand() * Math.PI * 2;
          const pitch = -0.18 + sRand() * 0.78;
          const roll = (sRand() - 0.5) * 0.75;
          const scale = 0.78 + sRand() * 0.52;
          leafSpawns.push({
            pos: pt,
            yaw,
            pitch,
            roll,
            scale,
            tone: sRand(),
            phase: sRand()
          });
        }
      }
    });

    // Geometría compartida de hoja elíptica de arbusto (nervadura + plegado en V + arqueo suave)
    const segU = 5;
    const segV = 8;
    const verts = [];
    const uvs = [];
    const indices = [];
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const wHalf = 0.29 * Math.sin(Math.PI * Math.pow(v, 0.78)) * (1.0 - 0.14 * v);
      const archZ = 0.12 * Math.sin(Math.PI * v) - 0.16 * Math.pow(v, 2.0);
      for (let iu = 0; iu <= segU; iu++) {
        const u = (iu / segU) * 2 - 1;
        const vFold = 0.045 * Math.abs(u) * Math.sin(Math.PI * v);
        verts.push(u * wHalf, v * 1.15, archZ + vFold);
        uvs.push((u + 1) * 0.5, v);
      }
    }
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = a + (segU + 1);
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }
    const shrubLeafGeo = new THREE.BufferGeometry();
    shrubLeafGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    shrubLeafGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    shrubLeafGeo.setIndex(indices);
    shrubLeafGeo.computeVertexNormals();

    const shrubLeafMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.64,
      metalness: 0.0,
      clearcoat: 0.03,
      clearcoatRoughness: 0.62,
      side: THREE.DoubleSide,
      envMapIntensity: 0.26
    });
    if (this.envMaterialEntries) {
      this.envMaterialEntries.push({ mat: shrubLeafMat, nightEnv: 0.05, dayEnv: 0.26 });
    }
    this.shrubLeafTime = { value: 0 };

    shrubLeafMat.onBeforeCompile = (shader) => {
      shader.uniforms.uShrubTime = this.shrubLeafTime;
      shader.uniforms.uShrubDay = this.dayUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float aTone;
          attribute float aPhase;
          uniform float uShrubTime;
          varying float vShrubTone;
          varying vec2 vShrubUv;
          float sbHash(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
          float sbNoise(float x) {
            float i = floor(x);
            float f = fract(x);
            float u = f * f * (3.0 - 2.0 * f);
            return mix(sbHash(i), sbHash(i + 1.0), u);
          }`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vShrubTone = aTone;
          vShrubUv = uv;
          float sbV = clamp(uv.y, 0.0, 1.0);
          float sbFront = uShrubTime * 0.78 + aPhase * 6.0;
          float sbGust = smoothstep(0.38, 0.88, 0.56 * sbNoise(sbFront) + 0.44 * sbNoise(sbFront * 2.1 + 5.7));
          float sbFlex = sbV * sbV * (0.04 + 0.11 * sbGust);
          transformed.x += (sbNoise(uShrubTime * 4.2 + aPhase * 17.0) - 0.5) * sbFlex;
          transformed.z -= sbFlex * 0.75;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uShrubDay;
          varying float vShrubTone;
          varying vec2 vShrubUv;`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          // Tonos lineales botánicos profundos (bosque/oliva) para evitar sobreexposición blanca bajo el sol
          vec3 deepEmerald = vec3(0.016, 0.048, 0.010);
          vec3 freshOlive = vec3(0.046, 0.105, 0.018);
          vec3 leafTint = mix(deepEmerald, freshOlive, vShrubTone);
          float midrib = exp(-pow(abs(vShrubUv.x - 0.5) * 9.0, 2.0));
          float latVein = 0.90 + 0.10 * sin(vShrubUv.y * 26.0 - abs(vShrubUv.x - 0.5) * 14.0);
          leafTint = mix(leafTint * latVein, vec3(0.085, 0.145, 0.028), midrib * 0.45);
          // Cara inferior más grisácea-oliva al voltearse con el viento
          if (!gl_FrontFacing) leafTint *= vec3(0.74, 0.86, 0.68);
          // De noche igualar brillo lunar frío al césped para evitar siluetas negras
          vec3 nightShrubTint = leafTint * vec3(1.10, 1.55, 2.35);
          diffuseColor.rgb = mix(nightShrubTint, leafTint, uShrubDay);`
        )
        .replace(
          '#include <dithering_fragment>',
          `float sbFres = pow(clamp(1.0 - abs(vNormal.z), 0.0, 1.0), 2.4);
          gl_FragColor.rgb += vec3(0.014, 0.024, 0.048) * sbFres * (1.0 - uShrubDay);
          #include <dithering_fragment>`
        );
      this.injectCloudShadowIntoShader(shader);
    };

    const leafCount = leafSpawns.length;
    const shrubLeavesMesh = new THREE.InstancedMesh(shrubLeafGeo, shrubLeafMat, leafCount);
    const sTone = new Float32Array(leafCount);
    const sPhase = new Float32Array(leafCount);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < leafCount; i++) {
      const sp = leafSpawns[i];
      dummy.position.copy(sp.pos);
      dummy.rotation.set(sp.pitch, sp.roll, sp.yaw);
      dummy.scale.set(sp.scale, sp.scale, sp.scale);
      dummy.updateMatrix();
      shrubLeavesMesh.setMatrixAt(i, dummy.matrix);
      sTone[i] = sp.tone;
      sPhase[i] = sp.phase;
    }

    shrubLeafGeo.setAttribute('aTone', new THREE.InstancedBufferAttribute(sTone, 1));
    shrubLeafGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(sPhase, 1));
    shrubLeavesMesh.instanceMatrix.needsUpdate = true;
    shrubLeavesMesh.castShadow = true;
    shrubLeavesMesh.receiveShadow = true;
    shrubLeavesMesh.frustumCulled = false;

    const shrubDepthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      side: THREE.DoubleSide
    });
    shrubDepthMat.onBeforeCompile = (shader) => {
      shader.uniforms.uShrubTime = this.shrubLeafTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float aPhase;
          uniform float uShrubTime;
          float sbdHash(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
          float sbdNoise(float x) {
            float i = floor(x);
            float f = fract(x);
            float u = f * f * (3.0 - 2.0 * f);
            return mix(sbdHash(i), sbdHash(i + 1.0), u);
          }`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float sbdV = clamp(uv.y, 0.0, 1.0);
          float sbdFront = uShrubTime * 0.78 + aPhase * 6.0;
          float sbdGust = smoothstep(0.38, 0.88, 0.56 * sbdNoise(sbdFront) + 0.44 * sbdNoise(sbdFront * 2.1 + 5.7));
          float sbdFlex = sbdV * sbdV * (0.04 + 0.11 * sbdGust);
          transformed.x += (sbdNoise(uShrubTime * 4.2 + aPhase * 17.0) - 0.5) * sbdFlex;
          transformed.z -= sbdFlex * 0.75;`
        );
    };
    shrubLeavesMesh.customDepthMaterial = shrubDepthMat;
    this.shrubLeavesMesh = shrubLeavesMesh;
    this.shrubGroup.add(shrubLeavesMesh);
  }

  buildNightMotes() {
    // Luciérnagas intermitentes de noche: permanecen apagadas ~68% del tiempo, destellan en amarillo-verde cálido y desaparecen
    const count = 36;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (i % 5) * 0.72;
      const rad = 0.85 + ((i * 7 + 3) % 11) * 0.62;
      positions[i * 3] = Math.cos(ang) * rad;
      positions[i * 3 + 1] = Math.sin(ang) * rad + 0.6;
      // Repartidas desde sobre el césped hasta alrededor del tallo, hojas y capullo
      const alt = (i % 3 === 0)
        ? (this.groundZ + 2.2 + (i % 6) * 0.85)
        : (this.groundZ + 0.42 + (i % 6) * 0.42);
      positions[i * 3 + 2] = alt;
      phases[i] = ((i * 0.371) % 1.0);
    }

    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    moteGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    const pr = (this.renderer && this.renderer.getPixelRatio()) || 1.0;
    this.motesMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uNightOpacity: { value: 1.0 },
        uPixelRatio: { value: pr }
      },
      vertexShader: `
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vFlash;
        void main() {
          vec3 p = position;
          float seed = aPhase * 6.2831;
          // Vuelo errático lento sobre la pradera nocturna
          p.x += sin(uTime * 0.42 + seed) * 0.55 + cos(uTime * 0.85 + seed * 1.7) * 0.22;
          p.y += cos(uTime * 0.36 + seed * 1.3) * 0.50 + sin(uTime * 0.72 + seed * 2.1) * 0.20;
          p.z += sin(uTime * 0.55 + seed * 0.9) * 0.32;

          // Ciclo de destello de luciérnaga real: apagada ~68% del tiempo, sube rápido y se desvanece suavemente
          float period = 4.6 + aPhase * 5.2;
          float cyc = fract(uTime / period + aPhase * 0.83);
          float rise = smoothstep(0.02, 0.08, cyc);
          float fade = 1.0 - smoothstep(0.08, 0.34, cyc);
          vFlash = rise * fade;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (320.0 * uPixelRatio / max(1.0, -mv.z)) * (0.55 + 0.75 * vFlash);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uNightOpacity;
        varying float vFlash;
        void main() {
          float eff = vFlash * uNightOpacity;
          if (eff < 0.01) discard;
          float d = length(gl_PointCoord - vec2(0.5));
          float core = smoothstep(0.16, 0.0, d);
          float halo = smoothstep(0.50, 0.0, d);
          halo = halo * halo;
          // Bioluminiscencia verde-amarillo cálido real de luciérnaga
          vec3 colCore = vec3(1.85, 2.35, 0.42);
          vec3 colHalo = vec3(0.75, 1.25, 0.16);
          vec3 glowCol = colHalo * halo * 0.85 + colCore * core;
          float alpha = clamp((halo * 0.55 + core * 0.85) * eff, 0.0, 1.0);
          gl_FragColor = vec4(glowCol * eff, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.nightMotes = new THREE.Points(moteGeo, this.motesMat);
    this.nightMotes.frustumCulled = false;
    this.scene.add(this.nightMotes);
  }

  buildStemAndLeaves() {
    // Tallo botánico completo y esbelto desde el receptáculo de la flor hasta el césped (z = -5.55)
    const stemMat = new THREE.MeshPhysicalMaterial({
      color: 0x4b7433,
      roughness: 0.66,
      metalness: 0.0,
      clearcoat: 0.04,
      clearcoatRoughness: 0.72,
      envMapIntensity: 0.42
    });
    if (this.envMaterialEntries) {
      this.envMaterialEntries.push({ mat: stemMat, nightEnv: 0.04, dayEnv: 0.42 });
    }
    stemMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec2 vStemUv;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vStemUv = uv;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec2 vStemUv;`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          // Fibras vasculares longitudinales y gradiente de savia verde natural en espacio lineal
          float stemRibs = 0.92 + 0.08 * sin(vStemUv.x * 56.0);
          vec3 baseSage = vec3(0.036, 0.092, 0.015);
          vec3 topChartreuse = vec3(0.072, 0.150, 0.026);
          diffuseColor.rgb = mix(topChartreuse, baseSage, smoothstep(0.05, 0.85, vStemUv.y)) * stemRibs;`
        );
      this.injectCloudShadowIntoShader(shader);
    };

    this.stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, -0.84),
      new THREE.Vector3(0.03, 0.09, -2.02),
      new THREE.Vector3(-0.06, -0.05, -3.72),
      new THREE.Vector3(0.09, -0.22, this.groundZ - 0.18)
    ]);

    const stemSegs = 28;
    const radSegs = 12;
    const stemGeo = new THREE.TubeGeometry(this.stemCurve, stemSegs, 0.098, radSegs, false);
    // Engrosar suavemente hacia la base del suelo (t=1) y estrechar ligeramente bajo el receptáculo
    const stemPos = stemGeo.attributes.position;
    for (let i = 0; i < stemPos.count; i++) {
      const ringIdx = Math.floor(i / (radSegs + 1));
      const t = Math.min(1, ringIdx / stemSegs);
      const center = this.stemCurve.getPointAt(t);
      const taper = this.lerp(0.84, 1.18, Math.pow(t, 0.75));
      stemPos.setXYZ(
        i,
        center.x + (stemPos.getX(i) - center.x) * taper,
        center.y + (stemPos.getY(i) - center.y) * taper,
        center.z + (stemPos.getZ(i) - center.z) * taper
      );
    }
    stemPos.needsUpdate = true;
    stemGeo.computeVertexNormals();

    const stemMesh = new THREE.Mesh(stemGeo, stemMat);
    stemMesh.castShadow = true;
    stemMesh.receiveShadow = true;
    this.flowerGroup.add(stemMesh);

    // Toro floral redondeado y ahusado (Lathe) que envuelve firmemente la base de los tépalos sin corte plano
    const torusPoints = [
      new THREE.Vector2(0.001, -0.98),
      new THREE.Vector2(0.082, -0.96),
      new THREE.Vector2(0.092, -0.88),
      new THREE.Vector2(0.118, -0.80),
      new THREE.Vector2(0.125, -0.74),
      new THREE.Vector2(0.085, -0.69),
      new THREE.Vector2(0.001, -0.67)
    ];
    const receptacleGeo = new THREE.LatheGeometry(torusPoints, 18);
    receptacleGeo.rotateX(Math.PI / 2);
    const receptacle = new THREE.Mesh(receptacleGeo, stemMat);
    receptacle.castShadow = true;
    receptacle.receiveShadow = true;
    this.flowerHeadContent.add(receptacle);
    this.stemMat = stemMat;

    // 7 hojas caulinares en filotaxia espiral dorada (~137°) espaciadas en altura para evitar traslapes
    const leafConfigs = [
      { id: 1, angle: 28,  length: 2.85, width: 0.42, tStem: 0.09, arch: 0.22, droop: 0.36, twist: 0.11 },
      { id: 2, angle: 165, length: 2.90, width: 0.45, tStem: 0.16, arch: 0.20, droop: 0.38, twist: -0.10 },
      { id: 3, angle: 302, length: 2.95, width: 0.43, tStem: 0.24, arch: 0.22, droop: 0.42, twist: 0.10 },
      { id: 4, angle: 88,  length: 2.88, width: 0.44, tStem: 0.34, arch: 0.20, droop: 0.46, twist: -0.12 },
      { id: 5, angle: 224, length: 2.96, width: 0.43, tStem: 0.44, arch: 0.22, droop: 0.50, twist: 0.11 },
      { id: 2, angle: 348, length: 2.70, width: 0.41, tStem: 0.55, arch: 0.20, droop: 0.54, twist: -0.09 },
      { id: 4, angle: 128, length: 2.60, width: 0.40, tStem: 0.66, arch: 0.18, droop: 0.56, twist: 0.10 }
    ];

    const su = 12;
    const sv = 28;
    const leafMatCache = {};

    leafConfigs.forEach((cfg, idx) => {
      if (!leafMatCache[cfg.id]) {
        leafMatCache[cfg.id] = this.createLeafMaterial(cfg.id);
      }
      const { leafMat, depthMat } = leafMatCache[cfg.id];
      const profile = window.LEAF_WIDTH_PROFILES && window.LEAF_WIDTH_PROFILES[cfg.id];

      const vertCount = (su + 1) * (sv + 1);
      const positions = new Float32Array(vertCount * 3);
      const uvs = new Float32Array(vertCount * 2);

      const theta = ((90 - cfg.angle) * Math.PI) / 180;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const sideX = sinT;
      const sideY = -cosT;

      const nodePt = this.stemCurve.getPointAt(cfg.tStem);
      const halfWidths = new Float32Array(sv + 1);
      for (let iv = 0; iv <= sv; iv++) {
        const v = iv / sv;
        // Nace dentro del tallo (r=0.02) abrazándolo como hoja sésil sin ranura de aire
        const r = 0.02 + cfg.length * Math.pow(v, 0.95);
        // Curva suave: nace anclada en el tallo, arquea y cae graciosamente en punta
        const zSpine = nodePt.z + cfg.arch * Math.sin(Math.PI * Math.pow(v, 0.78)) - cfg.droop * Math.pow(v, 1.85);
        const claspBase = 0.20 * Math.pow(1.0 - Math.min(1.0, v * 5.0), 1.5);
        const leafWidthFactor = Math.min(1.0, Math.max(0.05, Math.max(claspBase, this.sampleWidthProfile(profile, v) * 1.04)));
        halfWidths[iv] = cfg.width * leafWidthFactor;

        for (let iu = 0; iu <= su; iu++) {
          const u = (iu / su) * 2 - 1;
          const i = iv * (su + 1) + iu;

          const lat = u * halfWidths[iv];
          // Sección en V sutil propia de las hojas de lirio + ligera torsión orgánica
          const vFold = 0.085 * Math.abs(u) * Math.sin(Math.PI * v);
          const leafTwist = cfg.twist * u * Math.pow(v, 1.4);

          positions[i * 3] = nodePt.x + r * cosT + lat * sideX;
          positions[i * 3 + 1] = nodePt.y + r * sinT + lat * sideY;
          positions[i * 3 + 2] = zSpine + vFold + leafTwist;

          uvs[i * 2] = 0.5 + 0.5 * u * leafWidthFactor;
          uvs[i * 2 + 1] = v;
        }
      }

      const indices = [];
      for (let iv = 0; iv < sv; iv++) {
        for (let iu = 0; iu < su; iu++) {
          const a = iv * (su + 1) + iu;
          const b = a + 1;
          const c = a + (su + 1);
          const d = c + 1;
          indices.push(a, b, d);
          indices.push(a, d, c);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(geo, leafMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.customDepthMaterial = depthMat;
      this.flowerGroup.add(mesh);

      const leafFlexRow = new Float32Array(sv + 1);
      const leafLatRow = new Float32Array(sv + 1);
      const leafWindPow18 = new Float32Array(sv + 1);
      for (let iv = 0; iv <= sv; iv++) {
        const lv = iv / sv;
        leafFlexRow[iv] = Math.pow(lv, 1.58);
        leafLatRow[iv] = Math.pow(lv, 1.72);
        leafWindPow18[iv] = Math.pow(lv, 1.8);
      }

      const liveSpine = Array.from({ length: sv + 1 }, () => ({ x: 0, y: 0, z: 0, w: 0 }));
      this.leafEntries.push({
        mesh,
        geo,
        restPositions: new Float32Array(positions),
        restPosBud: null,
        restNormBud: null,
        restPosOpen: null,
        restNormOpen: null,
        leafFlexRow,
        leafLatRow,
        leafWindPow18,
        cachedLeafPose: null,
        halfWidths,
        liveSpine,
        dropSmooth: new Float32Array(sv + 1),
        dropTemp: new Float32Array(sv + 1),
        su,
        sv,
        cosT,
        sinT,
        sideX,
        sideY,
        cfg,
        idx
      });
    });

    // Pre-resolver colisiones hoja-hoja, hoja-pétalo y suelo UNA SOLA VEZ para p=0 (capullo) y p=1 (flor abierta)
    this.bakeStaticLeafCollisions(0.0, 'restPosBud', 'restNormBud');
    this.bakeStaticLeafCollisions(1.0, 'restPosOpen', 'restNormOpen');
  }

  bakeStaticLeafCollisions(bloomWeight, posField, normField) {
    if (!this.leafEntries || this.leafEntries.length === 0) return;
    const minGroundZ = this.groundZ + 0.06;

    for (let li = 0; li < this.leafEntries.length; li++) {
      const entry = this.leafEntries[li];
      const { restPositions, halfWidths, liveSpine, su, sv } = entry;
      const centerU = Math.floor(su / 2);
      const solved = new Float32Array(restPositions);
      for (let iv = 0; iv <= sv; iv++) {
        const ci = (iv * (su + 1) + centerU) * 3;
        liveSpine[iv].x = solved[ci];
        liveSpine[iv].y = solved[ci + 1];
        liveSpine[iv].z = solved[ci + 2];
        liveSpine[iv].w = halfWidths[iv];
      }
      entry._tmpSolved = solved;
    }

    for (let li = 0; li < this.leafEntries.length; li++) {
      const entry = this.leafEntries[li];
      const { geo, liveSpine, dropSmooth, dropTemp, su, sv, _tmpSolved: pos } = entry;
      const centerU = Math.floor(su / 2);
      dropSmooth.fill(0);
      let anyDrop = false;

      for (let iv = 2; iv <= sv; iv++) {
        const sp = liveSpine[iv];
        let reqDrop = 0;
        for (let lj = 0; lj < li; lj++) {
          const upper = this.leafEntries[lj];
          const uSpine = upper.liveSpine;
          for (let jv = 3; jv <= upper.sv; jv += 2) {
            const up = uSpine[jv];
            const dx = sp.x - up.x;
            const dy = sp.y - up.y;
            const clearR = sp.w + up.w + 0.14;
            const distSq = dx * dx + dy * dy;
            if (distSq < clearR * clearR) {
              const distRatio = Math.sqrt(distSq) / clearR;
              const prox = 1.0 - distRatio * distRatio;
              const minZGap = 0.22 * (0.45 + 0.55 * prox);
              const targetZ = up.z - minZGap;
              if (sp.z > targetZ) {
                reqDrop = Math.max(reqDrop, (sp.z - targetZ) * prox);
              }
            }
          }
        }
        if (bloomWeight > 0.01) {
          const rXY = Math.hypot(sp.x, sp.y);
          if (rXY > 0.45 && rXY < 3.1) {
            const tR = Math.min(1, Math.max(0, (rXY - 0.05) / 2.85));
            const petalFloorZ = -1.04 + 1.24 * this.smoothstep(0, 0.42, tR) - 0.78 * Math.pow(Math.max(0, tR - 0.35) / 0.65, 1.85) - 0.20;
            if (sp.z > petalFloorZ) {
              reqDrop = Math.max(reqDrop, (sp.z - petalFloorZ) * bloomWeight);
            }
          }
        }
        if (reqDrop > 0.001) {
          dropSmooth[iv] = reqDrop;
          anyDrop = true;
        }
      }

      if (anyDrop) {
        for (let pass = 0; pass < 2; pass++) {
          dropTemp[0] = 0;
          dropTemp[1] = dropSmooth[1] * 0.5;
          for (let iv = 2; iv < sv; iv++) {
            dropTemp[iv] = dropSmooth[iv - 1] * 0.25 + dropSmooth[iv] * 0.5 + dropSmooth[iv + 1] * 0.25;
          }
          dropTemp[sv] = dropSmooth[sv - 1] * 0.3 + dropSmooth[sv] * 0.7;
          dropSmooth.set(dropTemp);
        }
        for (let iv = 1; iv <= sv; iv++) {
          const dZ = dropSmooth[iv];
          if (dZ <= 0.0005) continue;
          for (let iu = 0; iu <= su; iu++) {
            const b = (iv * (su + 1) + iu) * 3;
            pos[b + 2] = Math.max(minGroundZ, pos[b + 2] - dZ);
          }
          const ci = (iv * (su + 1) + centerU) * 3;
          liveSpine[iv].z = pos[ci + 2];
        }
      }

      geo.attributes.position.array.set(pos);
      geo.computeVertexNormals();
      entry[posField] = pos;
      entry[normField] = new Float32Array(geo.attributes.normal.array);
      delete entry._tmpSolved;
    }
  }

  updateLeavesWind(windTime) {
    if (!this.leafEntries || this.leafEntries.length === 0) return;

    const minGroundZ = this.groundZ + 0.06;
    const bloomFloorWeight = this.smoothstep(0.18, 0.85, this.bloomProgress || 0);
    const isBud = bloomFloorWeight <= 0.001;
    const isOpen = bloomFloorWeight >= 0.999;

    for (let li = 0; li < this.leafEntries.length; li++) {
      const entry = this.leafEntries[li];
      const {
        geo, restPosBud, restNormBud, restPosOpen, restNormOpen,
        leafFlexRow, leafLatRow, leafWindPow18,
        su, sv, cosT, sinT, sideX, sideY, cfg, idx
      } = entry;

      const posAttr = geo.attributes.position;
      const normAttr = geo.attributes.normal;
      const pos = posAttr.array;

      const gust = this.sampleWind(windTime, cosT * 1.6, sinT * 1.6, idx * 1.47 + (cfg.tStem || 0) * 2.1);
      const heightAtten = 1.0 - (cfg.tStem || 0) * 0.35;
      const zSway = (gust.push * 0.068 + gust.shudder * 0.018) * heightAtten;
      const latSway = (gust.cross * 0.048 + gust.shudder * 0.015) * heightAtten;
      const rollTwist = gust.shudder * 0.013 * heightAtten;

      if (isBud && restNormBud && entry.cachedLeafPose !== 'bud') {
        normAttr.array.set(restNormBud);
        normAttr.needsUpdate = true;
        entry.cachedLeafPose = 'bud';
      } else if (isOpen && restNormOpen && entry.cachedLeafPose !== 'open') {
        normAttr.array.set(restNormOpen);
        normAttr.needsUpdate = true;
        entry.cachedLeafPose = 'open';
      } else if (!isBud && !isOpen) {
        entry.cachedLeafPose = 'morph';
      }

      const srcA = isOpen ? restPosOpen : restPosBud;
      const srcB = restPosOpen;

      for (let iv = 0; iv <= sv; iv++) {
        const v = iv / sv;
        const flex = leafFlexRow[iv];
        const latFlex = leafLatRow[iv];
        const ripple = gust.shudder * 0.009 * (this.noise1D(windTime * 5.5 - v * 3.5 + idx) - 0.5) * leafWindPow18[iv];
        const dx = sideX * (latSway * latFlex);
        const dy = sideY * (latSway * latFlex);
        const zWindBase = zSway * flex + ripple;
        const rollAmp = rollTwist * flex;

        for (let iu = 0; iu <= su; iu++) {
          const i = iv * (su + 1) + iu;
          const u = (iu / su) * 2 - 1;
          const b = i * 3;
          const bx = (!isBud && !isOpen) ? (srcA[b] + (srcB[b] - srcA[b]) * bloomFloorWeight) : srcA[b];
          const by = (!isBud && !isOpen) ? (srcA[b + 1] + (srcB[b + 1] - srcA[b + 1]) * bloomFloorWeight) : srcA[b + 1];
          const bz = (!isBud && !isOpen) ? (srcA[b + 2] + (srcB[b + 2] - srcA[b + 2]) * bloomFloorWeight) : srcA[b + 2];

          pos[b] = bx + dx;
          pos[b + 1] = by + dy;
          pos[b + 2] = Math.max(minGroundZ, bz + zWindBase + rollAmp * u);
        }
      }

      posAttr.needsUpdate = true;
      if (!isBud && !isOpen) {
        geo.computeVertexNormals();
      }
    }
  }

  loadCenterTexture(key, fallbackPath) {
    const src = (window.CENTER_TEXTURES && window.CENTER_TEXTURES[key]) || fallbackPath;
    const tex = new THREE.TextureLoader().load(src);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  }

  buildPistil() {
    this.pistilGroup = new THREE.Group();

    const styleTex = this.loadCenterTexture('style', 'assets/center/pistilo.png');
    const styleMat = this.attachCloudShadow(new THREE.MeshStandardMaterial({
      map: styleTex,
      roughness: 0.44,
      metalness: 0.0
    }));
    // Estilo largo botánico naciendo dentro de la garganta cerrada del embudo (-0.70)
    const styleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, -0.70),
      new THREE.Vector3(0.05, -0.22, 0.16),
      new THREE.Vector3(0.14, -0.44, 0.94)
    ]);
    const tubeSegs = 20;
    const radSegs = 12;
    const styleGeo = new THREE.TubeGeometry(styleCurve, tubeSegs, 0.036, radSegs, false);

    // Guardar posiciones base y factor flexible t∈[0..1] para doblar el estilo en cada ráfaga de viento
    const sPos = styleGeo.attributes.position;
    const ringT = new Float32Array(sPos.count);
    const pistilFlexPow = new Float32Array(sPos.count);
    for (let i = 0; i < sPos.count; i++) {
      const ringIdx = Math.floor(i / (radSegs + 1));
      const tVal = Math.min(1, ringIdx / tubeSegs);
      ringT[i] = tVal;
      pistilFlexPow[i] = Math.pow(tVal, 1.6);
    }
    this.pistilRestPos = new Float32Array(sPos.array);
    this.pistilRingT = ringT;
    this.pistilFlexPow = pistilFlexPow;
    this.pistilTipBase = new THREE.Vector3(0.14, -0.44, 0.96);

    this.pistilStyle = new THREE.Mesh(styleGeo, styleMat);
    this.pistilStyle.castShadow = true;
    this.pistilGroup.add(this.pistilStyle);

    // Estigma trilobulado húmedo real (carmesí brillante) elevado claramente sobre las anteras
    const stigmaTex = this.loadCenterTexture('stigma', 'assets/center/estigma.png');
    const stigmaMat = this.attachCloudShadow(new THREE.MeshPhysicalMaterial({
      map: stigmaTex,
      bumpMap: stigmaTex,
      bumpScale: 0.020,
      roughness: 0.24,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
      envMapIntensity: 0.9
    }));
    const stigmaGroup = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), stigmaMat);
      const a = (i * 2 * Math.PI) / 3 + 0.35;
      lobe.position.set(Math.cos(a) * 0.042, Math.sin(a) * 0.042, 0);
      lobe.scale.set(1.28, 0.96, 0.88);
      lobe.rotation.z = a;
      stigmaGroup.add(lobe);
    }
    stigmaGroup.position.copy(this.pistilTipBase);
    this.pistilStigma = stigmaGroup;
    this.pistilGroup.add(stigmaGroup);

    this.flowerHeadContent.add(this.pistilGroup);
  }

  buildStamens() {
    const filamentTex = this.loadCenterTexture('filament', 'assets/center/filamento.png');
    const filamentMat = this.attachCloudShadow(new THREE.MeshStandardMaterial({
      map: filamentTex,
      roughness: 0.46,
      metalness: 0.0
    }));

    const antherTex = this.loadCenterTexture('anther', 'assets/center/antera.png');
    const antherMat = this.attachCloudShadow(new THREE.MeshStandardMaterial({
      map: antherTex,
      bumpMap: antherTex,
      bumpScale: 0.052,
      roughness: 0.92,
      metalness: 0.0
    }));

    // Asimetría botánica natural: verticilo interno ligeramente más largo y abierto; externo más corto y erguido
    const angleOffsets = [22, 86, 142, 206, 268, 326];

    for (let i = 0; i < 6; i++) {
      const isLongWhorl = i % 2 === 0;
      const angle = (angleOffsets[i] * Math.PI) / 180;
      const group = new THREE.Group();

      // Antera versátil bilobulada colgando en equilibrio T sobre el ápice del filamento
      const anther = new THREE.Group();
      const sacGeo = new THREE.SphereGeometry(0.042, 14, 12);
      sacGeo.scale(3.05, 0.80, 0.86);

      const sacLeft = new THREE.Mesh(sacGeo, antherMat);
      sacLeft.position.set(0, 0.019, 0);
      sacLeft.castShadow = true;

      const sacRight = new THREE.Mesh(sacGeo, antherMat);
      sacRight.position.set(0, -0.019, 0);
      sacRight.castShadow = true;

      anther.add(sacLeft);
      anther.add(sacRight);

      const filamentMesh = new THREE.Mesh(new THREE.BufferGeometry(), filamentMat);
      filamentMesh.castShadow = true;

      group.add(filamentMesh);
      group.add(anther);
      this.flowerHeadContent.add(group);

      this.stamenEntries.push({
        angle,
        group,
        filamentMesh,
        anther,
        index: i,
        reachR: isLongWhorl ? 1.06 : 0.84,
        tipZ: isLongWhorl ? 0.78 : 0.94,
        tiltTilt: (i % 3 - 1) * 0.14,
        restPositions: null,
        ringT: null,
        tipBase: new THREE.Vector3()
      });
    }
  }

  buildSideBuds() {
    if (!this.stemCurve) return;
    this.sideBudEntries = [];

    const pedicelMat = this.stemMat || this.attachCloudShadow(new THREE.MeshPhysicalMaterial({
      color: 0x264816,
      roughness: 0.62,
      metalness: 0.0,
      clearcoat: 0.05,
      envMapIntensity: 0.42
    }));

    const budConfigs = [
      // Pedicelos con ángulo agudo ascendente natural (~42°) desde nodos más bajos del tallo
      { tStem: 0.17, outX: 2.35, outY: 1.25, liftZ: 1.48, len: 1.30, maxR: 0.28, blush: 0.85, seed: 2.3 },
      { tStem: 0.27, outX: -2.28, outY: 0.38, liftZ: 1.34, len: 1.04, maxR: 0.22, blush: 0.50, seed: 5.1 }
    ];

    budConfigs.forEach((cfg) => {
      const nodePt = this.stemCurve.getPointAt(cfg.tStem);
      const budPivot = new THREE.Group();
      budPivot.position.copy(nodePt);
      this.flowerGroup.add(budPivot);

      const mid = new THREE.Vector3(cfg.outX * 0.34, cfg.outY * 0.34, cfg.liftZ * 0.60);
      const end = new THREE.Vector3(cfg.outX, cfg.outY, cfg.liftZ);
      const pedCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), mid, end]);
      const pedGeo = new THREE.TubeGeometry(pedCurve, 14, 0.044, 8, false);
      const pedMesh = new THREE.Mesh(pedGeo, pedicelMat);
      pedMesh.castShadow = true;
      pedMesh.receiveShadow = true;
      budPivot.add(pedMesh);

      // Pequeña bráctea / engrosamiento nodal donde el pedicelo se inserta al tallo
      const nodeCollar = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), pedicelMat);
      nodeCollar.scale.set(0.95, 0.95, 1.45);
      budPivot.add(nodeCollar);

      const tipDir = pedCurve.getTangentAt(1.0).normalize();
      const calyxLathe = new THREE.LatheGeometry([
        new THREE.Vector2(0.001, -0.06),
        new THREE.Vector2(0.044, -0.04),
        new THREE.Vector2(0.062, 0.06),
        new THREE.Vector2(0.001, 0.12)
      ], 12);
      const calyx = new THREE.Mesh(calyxLathe, pedicelMat);
      calyx.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir);
      calyx.position.copy(end);
      budPivot.add(calyx);

      // Capullo lateral fusiforme unido continuamente sobre el cáliz (sin escalón)
      const sPhi = 30;
      const sV = 18;
      const bVerts = [];
      const bUvs = [];
      const bIndices = [];
      for (let iv = 0; iv <= sV; iv++) {
        const v = iv / sV;
        const neck = 0.056 * Math.pow(1.0 - v, 2.2);
        const envR = neck + cfg.maxR * Math.sin(Math.PI * Math.pow(v, 0.84));
        const ribMask = Math.sin(Math.PI * v);
        for (let ip = 0; ip <= sPhi; ip++) {
          const phi = (ip / sPhi) * Math.PI * 2;
          const sixRibs = Math.cos(phi * 6.0);
          const r = Math.max(0.004, envR * (0.91 + 0.09 * sixRibs * ribMask));
          bVerts.push(r * Math.cos(phi), r * Math.sin(phi), v * cfg.len);
          bUvs.push(ip / sPhi, v);
        }
      }
      for (let iv = 0; iv < sV; iv++) {
        for (let ip = 0; ip < sPhi; ip++) {
          const a = iv * (sPhi + 1) + ip;
          const b = a + 1;
          const c = a + (sPhi + 1);
          const d = c + 1;
          bIndices.push(a, b, d, a, d, c);
        }
      }
      const budGeo = new THREE.BufferGeometry();
      budGeo.setAttribute('position', new THREE.Float32BufferAttribute(bVerts, 3));
      budGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bUvs, 2));
      budGeo.setIndex(bIndices);
      budGeo.computeVertexNormals();

      const budMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.62,
        metalness: 0.0,
        clearcoat: 0.05,
        clearcoatRoughness: 0.58,
        envMapIntensity: 0.48
      });
      if (this.envMaterialEntries) {
        this.envMaterialEntries.push({ mat: budMat, nightEnv: 0.03, dayEnv: 0.48 });
      }
      const blushAmt = cfg.blush;
      budMat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\nvarying vec2 vBudUv;`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>\nvBudUv = uv;`);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\nvarying vec2 vBudUv;`)
          .replace(
            '#include <map_fragment>',
            `#include <map_fragment>
            float rib = 0.5 + 0.5 * cos(vBudUv.x * 6.2831853 * 6.0);
            vec3 greenKeel = vec3(0.08, 0.18, 0.035);
            vec3 blushRose = vec3(0.76, 0.20, 0.32);
            vec3 creamTip = vec3(0.76, 0.72, 0.62);
            vec3 sideCol = mix(creamTip, blushRose, ${blushAmt.toFixed(2)} * smoothstep(0.18, 0.72, vBudUv.y) * (1.0 - smoothstep(0.80, 1.0, vBudUv.y)));
            vec3 budCol = mix(sideCol, greenKeel, pow(rib, 1.8) * (1.0 - 0.52 * smoothstep(0.35, 0.92, vBudUv.y)));
            budCol = mix(greenKeel * 0.88, budCol, smoothstep(0.04, 0.34, vBudUv.y));
            diffuseColor.rgb = budCol;`
          );
        this.injectCloudShadowIntoShader(shader);
      };

      const budMesh = new THREE.Mesh(budGeo, budMat);
      budMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tipDir);
      budMesh.position.copy(end);
      budMesh.castShadow = true;
      budMesh.receiveShadow = true;
      budPivot.add(budMesh);

      this.sideBudEntries.push({ budPivot, seed: cfg.seed });
    });
  }

  updateSideBuds(windTime) {
    if (!this.sideBudEntries) return;
    for (let i = 0; i < this.sideBudEntries.length; i++) {
      const b = this.sideBudEntries[i];
      const g = this.sampleWind(windTime, i === 0 ? 1.1 : -1.1, 0.8, b.seed);
      b.budPivot.rotation.x = g.push * 0.032 + g.shudder * 0.008;
      b.budPivot.rotation.y = g.cross * 0.028 + g.shudder * 0.008;
    }
  }

  hash1(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  noise1D(x) {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    return this.lerp(this.hash1(i), this.hash1(i + 1), u);
  }

  sampleWind(t, wx, wy, seed = 0) {
    // Ráfagas suaves e intermitentes con arranque abrupto moderado (brisa natural ligera)
    const front = t * 0.82 - (wx * 0.42 + wy * 0.34);
    const macro = 0.56 * this.noise1D(front * 0.90 + seed * 0.19) + 0.44 * this.noise1D(front * 2.25 + 11.3 + seed * 0.71);
    const s = this.smoothstep(0.38, 0.88, macro);
    const burst = s * s * 0.68;
    const shudder = burst * (this.noise1D(t * 5.8 + seed * 3.13 + wx * 1.1) - 0.5) * 1.35;
    const cross = (0.15 + 0.85 * burst) * (this.noise1D(t * 3.8 + seed * 5.47 - wy * 0.9) - 0.5) * 1.25;
    return { push: burst, shudder, cross };
  }

  lerp(a, b, t) {
    return a + (b - a) * t;
  }

  smoothstep(e0, e1, x) {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  // ====================================================================
  // ECUACIÓN PARAMÉTRICA DEL PÉTALO (CAPULLO -> CÁLIZ -> LIRIO ARQUEADO)
  // ====================================================================
  updatePetalMesh(entry, localP, windTime, hoverLift) {
    const {
      petal, geo, cosT, sinT, sideX, sideY,
      budPos, budNorm, openPos, openNorm,
      rowFlexZ, rowShudV18, rowFlexLat, rowHoverZ,
      vertRollCoeff, vertMarginMask
    } = entry;
    const su = this.SEGS_U;
    const sv = this.SEGS_V;
    const posAttr = geo.attributes.position;
    const normAttr = geo.attributes.normal;
    const pos = posAttr.array;

    const pOpen = this.smoothstep(0.0, 1.0, localP);

    // 1. Capullo completamente cerrado: geometría y normales horneadas O(1)
    if (pOpen <= 0.001) {
      if (entry.cachedPose !== 'bud') {
        pos.set(budPos);
        normAttr.array.set(budNorm);
        posAttr.needsUpdate = true;
        normAttr.needsUpdate = true;
        entry.cachedPose = 'bud';
      }
      return;
    }

    // Ráfaga abrupta individual por pétalo + brisa moderada
    const openWindScale = this.smoothstep(0.22, 1.0, localP);
    const gust = this.sampleWind(windTime, cosT * 1.8, sinT * 1.8, petal.id * 1.63);
    const petalZFlex = (gust.push * 0.068 + gust.shudder * 0.018) * openWindScale;
    const petalLatFlex = (gust.cross * 0.042 + gust.shudder * 0.014) * openWindScale;
    const petalRollWind = gust.shudder * 0.015 * openWindScale;
    const shud009 = gust.shudder * 0.009 * openWindScale;
    const flutterCoeff = gust.shudder * 0.008 * openWindScale;

    // 2. Flor abierta en reposo: suma lineal directa sobre malla horneada sin pow/sin/exp/cos
    if (pOpen >= 0.999) {
      if (entry.cachedPose !== 'open') {
        normAttr.array.set(openNorm);
        normAttr.needsUpdate = true;
        entry.cachedPose = 'open';
      }

      for (let iv = 0; iv <= sv; iv++) {
        const v = iv / sv;
        const latOff = petalLatFlex * rowFlexLat[iv];
        const dx = sideX * latOff;
        const dy = sideY * latOff;
        const dzRow = rowHoverZ[iv] * hoverLift + petalZFlex * rowFlexZ[iv] + shud009 * rowShudV18[iv];
        const mFlut = flutterCoeff * (this.noise1D(windTime * 5.8 + v * 4.0 + petal.id) - 0.5);

        const rowOff = iv * (su + 1);
        for (let iu = 0; iu <= su; iu++) {
          const idx = rowOff + iu;
          const b = idx * 3;
          pos[b] = openPos[b] + dx;
          pos[b + 1] = openPos[b + 1] + dy;
          pos[b + 2] = openPos[b + 2] + dzRow + petalRollWind * vertRollCoeff[idx] + mFlut * vertMarginMask[idx];
        }
      }

      posAttr.needsUpdate = true;
      if (hoverLift > 0.01) {
        geo.computeVertexNormals();
      }
      return;
    }

    // 3. Transición capullo -> flor abierta (morph O(V) usando tablas horneadas)
    entry.cachedPose = 'morph';
    for (let iv = 0; iv <= sv; iv++) {
      const v = iv / sv;
      const latOff = petalLatFlex * rowFlexLat[iv];
      const dx = sideX * latOff;
      const dy = sideY * latOff;
      const dzRow = rowHoverZ[iv] * hoverLift + petalZFlex * rowFlexZ[iv] + shud009 * rowShudV18[iv];
      const mFlut = flutterCoeff * (this.noise1D(windTime * 5.8 + v * 4.0 + petal.id) - 0.5);

      const rowOff = iv * (su + 1);
      for (let iu = 0; iu <= su; iu++) {
        const idx = rowOff + iu;
        const b = idx * 3;
        const xo = openPos[b] + dx;
        const yo = openPos[b + 1] + dy;
        const zo = openPos[b + 2] + dzRow + petalRollWind * vertRollCoeff[idx] + mFlut * vertMarginMask[idx];
        pos[b] = budPos[b] + (xo - budPos[b]) * pOpen;
        pos[b + 1] = budPos[b + 1] + (yo - budPos[b + 1]) * pOpen;
        pos[b + 2] = budPos[b + 2] + (zo - budPos[b + 2]) * pOpen;
      }
    }

    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
  }

  updateCenterOrgans(globalP, windTime) {
    // Pistilo largo curvo: emerge al abrir y se flexiona elásticamente en las ráfagas de viento
    const pOpen = this.smoothstep(0.08, 0.92, globalP);
    if (this.pistilGroup) {
      const pScale = this.lerp(0.05, 1.0, pOpen);
      this.pistilGroup.visible = globalP > 0.04;
      this.pistilGroup.scale.set(pScale, pScale, pScale);
      this.pistilGroup.position.z = this.lerp(-0.45, 0.04, pOpen);

      if (this.pistilStyle && this.pistilRestPos && this.pistilRingT) {
        const gPistil = this.sampleWind(windTime, 0.14, -0.44, 7.7);
        const pxW = (gPistil.push * 0.052 + gPistil.shudder * 0.018) * pOpen;
        const pyW = (gPistil.cross * 0.042 + gPistil.shudder * 0.016) * pOpen;
        const pzW = -0.04 * (pxW * pxW + pyW * pyW);

        const sAttr = this.pistilStyle.geometry.attributes.position;
        const arr = sAttr.array;
        const rest = this.pistilRestPos;
        const fPow = this.pistilFlexPow;
        for (let i = 0; i < sAttr.count; i++) {
          const flex = fPow[i];
          const b = i * 3;
          arr[b] = rest[b] + pxW * flex;
          arr[b + 1] = rest[b + 1] + pyW * flex;
          arr[b + 2] = rest[b + 2] + pzW * flex;
        }
        sAttr.needsUpdate = true;

        if (this.pistilStigma && this.pistilTipBase) {
          this.pistilStigma.position.set(
            this.pistilTipBase.x + pxW,
            this.pistilTipBase.y + pyW,
            this.pistilTipBase.z + pzW
          );
          this.pistilStigma.rotation.set(-pyW * 1.4, pxW * 1.4, gPistil.shudder * 0.18);
        }
      }
    }

    // 6 Estambres asimétricos curvándose hacia arriba, con filamentos flexibles y anteras versátiles bailando al viento
    const spreadP = this.smoothstep(0.28, 1.0, globalP);
    const needsRebuild = Math.abs(spreadP - this.lastStamenP) > 0.002;
    const tubeSegs = 12;
    const radSegs = 6;
    if (needsRebuild) {
      this.lastStamenP = spreadP;
      this.stamenEntries.forEach((st) => {
        st.group.visible = globalP > 0.06;
        const rTip = this.lerp(0.05, st.reachR, spreadP);
        const zBase = this.lerp(-0.64, -0.68, spreadP);
        const zMid = this.lerp(0.10, 0.24, spreadP);
        const zTip = this.lerp(0.55, st.tipZ, spreadP);

        const cosA = Math.cos(st.angle);
        const sinA = Math.sin(st.angle);
        // Curva ligeramente ascendente hacia el lado frontal-inferior típica de Lilium Stargazer
        const ySweep = -0.10 * spreadP;

        const pts = [
          new THREE.Vector3(cosA * 0.04, sinA * 0.04, zBase),
          new THREE.Vector3(cosA * (rTip * 0.42), sinA * (rTip * 0.42) + ySweep * 0.35, zMid),
          new THREE.Vector3(cosA * rTip, sinA * rTip + ySweep, zTip)
        ];
        const curve = new THREE.CatmullRomCurve3(pts);

        st.filamentMesh.geometry.dispose();
        const fGeo = new THREE.TubeGeometry(curve, tubeSegs, 0.019, radSegs, false);
        const fPos = fGeo.attributes.position;
        const fRingT = new Float32Array(fPos.count);
        const fFlexPow = new Float32Array(fPos.count);
        for (let i = 0; i < fPos.count; i++) {
          const rIdx = Math.floor(i / (radSegs + 1));
          const tVal = Math.min(1, rIdx / tubeSegs);
          fRingT[i] = tVal;
          fFlexPow[i] = Math.pow(tVal, 1.68);
        }
        st.filamentMesh.geometry = fGeo;
        st.restPositions = new Float32Array(fPos.array);
        st.ringT = fRingT;
        st.flexPow = fFlexPow;
        st.tipBase.copy(pts[2]);
        st.anther.scale.setScalar(this.lerp(0.58, 1.0, spreadP));
      });
    }

    // Flexión elástica brusca por ráfaga en cada filamento + sacudida independiente de cada antera
    this.stamenEntries.forEach((st) => {
      st.group.visible = globalP > 0.06;
      if (!st.restPositions || !st.ringT) return;

      const cosA = Math.cos(st.angle);
      const sinA = Math.sin(st.angle);
      const gSt = this.sampleWind(windTime, cosA * 0.9, sinA * 0.9, st.index * 1.95 + 3.1);

      const wx = (gSt.push * 0.045 + gSt.shudder * 0.019) * spreadP;
      const wy = (gSt.cross * 0.038 + gSt.shudder * 0.017) * spreadP;
      const wz = -0.03 * (wx * wx + wy * wy);

      const fPos = st.filamentMesh.geometry.attributes.position;
      const arr = fPos.array;
      const rest = st.restPositions;
      const fPow = st.flexPow;
      for (let i = 0; i < fPos.count; i++) {
        const flex = fPow[i];
        const b = i * 3;
        arr[b] = rest[b] + wx * flex;
        arr[b + 1] = rest[b + 1] + wy * flex;
        arr[b + 2] = rest[b + 2] + wz * flex;
      }
      fPos.needsUpdate = true;

      st.anther.position.set(
        st.tipBase.x + wx,
        st.tipBase.y + wy,
        st.tipBase.z + wz
      );
      st.anther.rotation.set(
        0.38 * spreadP + wy * 1.4 + gSt.shudder * 0.11,
        st.tiltTilt + wx * 1.4 + gSt.cross * 0.11,
        st.angle + Math.PI / 2 + gSt.shudder * 0.14
      );
    });
  }

  updateGeometry(globalP, windTime = 0) {
    this.bloomProgress = globalP;

    // Cabeceo botánico natural de la corola (en capullo erguido suave; al abrirse mira 3/4 hacia adelante)
    if (this.flowerHead) {
      const pTilt = this.smoothstep(0.0, 1.0, globalP);
      const headGust = this.sampleWind(windTime, 0, 0, 1.7);
      this.flowerHead.rotation.x = this.lerp(0.15, 0.39, pTilt) + headGust.push * 0.012 + headGust.shudder * 0.004;
      this.flowerHead.rotation.y = this.lerp(-0.04, -0.10, pTilt) + headGust.cross * 0.010;
    }

    this.petalEntries.forEach((entry) => {
      const delay = entry.petal.delayOffset || 0;
      const localP = Math.max(0, Math.min(1, (globalP - delay * 0.42) / (1 - 0.42 * 0.35)));
      const hoverLift = this.hoverAmount[entry.petal.id] || 0;

      this.updatePetalMesh(entry, localP, windTime, hoverLift);

      // Posicionar y ajustar halo difuso exterior detrás del pétalo activo
      if (entry.auraMesh) {
        const active = hoverLift > 0.005 && localP > 0.35;
        entry.auraMesh.visible = active;
        if (active) {
          entry.auraMesh.material.uniforms.uHover.value = hoverLift;
          const theta = ((90 - entry.petal.angle) * Math.PI) / 180;
          const rMid = 1.62;
          const xMid = rMid * Math.cos(theta);
          const yMid = rMid * Math.sin(theta);
          const zMid = -0.92;
          entry.auraMesh.position.set(xMid, yMid, zMid);
          entry.auraMesh.rotation.set(0, 0, theta - Math.PI / 2);
          entry.auraMesh.scale.set(2.55, 3.65, 1);
        }
      }
    });

    // Luz puntual difusa azulada que rodea el pétalo activo e ilumina pétalos/hojas vecinas
    if (this.hoverLight) {
      let maxHover = 0;
      let activePetal = null;
      this.petalEntries.forEach(({ petal }) => {
        const h = this.hoverAmount[petal.id] || 0;
        if (h > maxHover) {
          maxHover = h;
          activePetal = petal;
        }
      });
      if (activePetal && maxHover > 0.005 && globalP > 0.35) {
        const theta = ((90 - activePetal.angle) * Math.PI) / 180;
        this.hoverLight.position.set(Math.cos(theta) * 1.55, Math.sin(theta) * 1.55, 0.72);
        this.hoverLight.intensity = maxHover * 1.45;
      } else {
        this.hoverLight.intensity = 0;
      }
    }

    this.updateCenterOrgans(globalP, windTime);
    this.updateSideBuds(windTime);
    this.updateCameraAngle(globalP);
  }

  // Prepara materiales de solo-profundidad (colorWrite:false) para evitar re-evaluar PBR/sombras/nubes en el pase de DoF
  initFastDepthProxies() {
    this.dofDepthSwaps = [];
    this.dofHiddenObjs = [];

    this.fastDepthOpaqueFront = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.FrontSide });
    this.fastDepthOpaqueDouble = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    const alphaCutoutCache = new Map();

    if (this.grassMat) {
      this.fastDepthGrassMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: this.grassMat.uniforms.uTime
        },
        vertexShader: `
          attribute float aPhase;
          attribute float aLean;
          attribute float aScaleW;
          attribute float aScaleH;
          attribute float aCurvePow;
          attribute float aFlexPow;
          uniform float uTime;
          float fgdHash(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453123); }
          float fgdNoise(float x) {
            float i = floor(x);
            float f = fract(x);
            float u = f * f * (3.0 - 2.0 * f);
            return mix(fgdHash(i), fgdHash(i + 1.0), u);
          }
          void main() {
            vec3 local = position;
            local.x *= aScaleW;
            local.y *= aScaleW;
            local.z *= aScaleH;
            float curve = aCurvePow * aLean * aScaleH;
            local.y += curve;
            local.z -= curve * curve * 0.22;
            #ifdef USE_INSTANCING
              vec4 worldBase = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
              vec4 worldPos4 = modelMatrix * instanceMatrix * vec4(local, 1.0);
            #else
              vec4 worldBase = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
              vec4 worldPos4 = modelMatrix * vec4(local, 1.0);
            #endif
            vec2 wp = worldBase.xy;
            float front = uTime * 0.82 - (wp.x * 0.42 + wp.y * 0.34);
            float macroG = 0.56 * fgdNoise(front * 0.90 + aPhase * 0.35) + 0.44 * fgdNoise(front * 2.25 + 11.3 + aPhase * 0.85);
            float burstG = smoothstep(0.38, 0.88, macroG);
            burstG = burstG * burstG * 0.68;
            float tremor = burstG * (fgdNoise(uTime * 5.8 + aPhase * 17.3 + wp.x) - 0.5) * 0.085;
            float crossTurb = (0.15 + 0.85 * burstG) * (fgdNoise(uTime * 3.8 + aPhase * 23.1 - wp.y) - 0.5) * 0.065;
            float windStr = 0.02 + burstG * 0.22 + tremor;
            float flex = aFlexPow * aScaleH;
            float wx = windStr * 0.88 * flex;
            float wy = (windStr * 0.42 + crossTurb) * flex;
            worldPos4.x += wx;
            worldPos4.y += wy;
            worldPos4.z -= (wx * wx + wy * wy) * 0.26;
            gl_Position = projectionMatrix * viewMatrix * worldPos4;
          }
        `,
        fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
        colorWrite: false,
        side: THREE.DoubleSide
      });
    }

    if (this.shrubLeavesMesh) {
      this.fastDepthShrubMat = new THREE.ShaderMaterial({
        uniforms: {
          uShrubTime: this.shrubLeafTime
        },
        vertexShader: `
          attribute float aPhase;
          uniform float uShrubTime;
          float fsbHash(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
          float fsbNoise(float x) {
            float i = floor(x);
            float f = fract(x);
            float u = f * f * (3.0 - 2.0 * f);
            return mix(fsbHash(i), fsbHash(i + 1.0), u);
          }
          void main() {
            vec3 pos = position;
            float sbV = clamp(uv.y, 0.0, 1.0);
            float sbFront = uShrubTime * 0.78 + aPhase * 6.0;
            float sbGust = smoothstep(0.38, 0.88, 0.56 * fsbNoise(sbFront) + 0.44 * fsbNoise(sbFront * 2.1 + 5.7));
            float sbFlex = sbV * sbV * (0.04 + 0.11 * sbGust);
            pos.x += (fsbNoise(uShrubTime * 4.2 + aPhase * 17.0) - 0.5) * sbFlex;
            pos.z -= sbFlex * 0.75;
            #ifdef USE_INSTANCING
              vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
            #else
              vec4 wp = modelMatrix * vec4(pos, 1.0);
            #endif
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
        colorWrite: false,
        side: THREE.DoubleSide
      });
    }

    const auraSet = new Set(this.petalEntries.map(e => e.auraMesh).filter(Boolean));
    if (this.scene) {
      this.scene.traverse((obj) => {
        if (!obj.isMesh && !obj.isInstancedMesh && !obj.isPoints) return;
        if (obj === this.shadowPlane || obj === this.nightMotes || auraSet.has(obj)) {
          this.dofHiddenObjs.push(obj);
          return;
        }
        if (obj === this.grassMesh && this.fastDepthGrassMat) {
          this.dofDepthSwaps.push({ mesh: obj, origMat: obj.material, fastMat: this.fastDepthGrassMat });
          return;
        }
        if (obj === this.shrubLeavesMesh && this.fastDepthShrubMat) {
          this.dofDepthSwaps.push({ mesh: obj, origMat: obj.material, fastMat: this.fastDepthShrubMat });
          return;
        }
        const mat = obj.material;
        if (!mat) return;
        if (mat.alphaTest > 0 && mat.map) {
          let cutMat = alphaCutoutCache.get(mat.map.uuid);
          if (!cutMat) {
            cutMat = new THREE.MeshBasicMaterial({
              map: mat.map,
              alphaTest: 0.35,
              side: THREE.DoubleSide,
              colorWrite: false
            });
            alphaCutoutCache.set(mat.map.uuid, cutMat);
          }
          this.dofDepthSwaps.push({ mesh: obj, origMat: mat, fastMat: cutMat });
        } else {
          const isDouble = mat.side === THREE.DoubleSide;
          this.dofDepthSwaps.push({
            mesh: obj,
            origMat: mat,
            fastMat: isDouble ? this.fastDepthOpaqueDouble : this.fastDepthOpaqueFront
          });
        }
      });
    }
  }

  cloneAtmoPreset(p) {
    return {
      dayFactor: p.dayFactor,
      motesOpacity: p.motesOpacity,
      defaultBloom: p.defaultBloom,
      skyColor: new THREE.Color(p.skyHex).convertSRGBToLinear(),
      keyPos: p.keyPos.slice(),
      keyCol: p.keyCol.slice(),
      keyInt: p.keyInt,
      ambSky: p.ambSky.slice(),
      ambGround: p.ambGround.slice(),
      ambInt: p.ambInt,
      rimCol: p.rimCol.slice(),
      rimInt: p.rimInt,
      shadowOpacity: p.shadowOpacity,
      shadowRadius: p.shadowRadius,
      groundTint: p.groundTint.slice(),
      grassTint: p.grassTint.slice()
    };
  }

  blendIntoCurrentAtmo(a, b, t) {
    const cur = this.currentAtmo;
    cur.dayFactor = this.lerp(a.dayFactor, b.dayFactor, t);
    cur.motesOpacity = this.lerp(a.motesOpacity, b.motesOpacity, t);
    cur.defaultBloom = this.lerp(a.defaultBloom, b.defaultBloom, t);

    const colA = a.skyColor || this._tmpColA || (this._tmpColA = new THREE.Color());
    if (!a.skyColor) colA.setHex(a.skyHex).convertSRGBToLinear();
    const colB = b.skyColor || this._tmpColB || (this._tmpColB = new THREE.Color());
    if (!b.skyColor) colB.setHex(b.skyHex).convertSRGBToLinear();
    cur.skyColor.lerpColors(colA, colB, t);

    for (let i = 0; i < 3; i++) {
      cur.keyPos[i] = this.lerp(a.keyPos[i], b.keyPos[i], t);
      cur.keyCol[i] = this.lerp(a.keyCol[i], b.keyCol[i], t);
      cur.ambSky[i] = this.lerp(a.ambSky[i], b.ambSky[i], t);
      cur.ambGround[i] = this.lerp(a.ambGround[i], b.ambGround[i], t);
      cur.rimCol[i] = this.lerp(a.rimCol[i], b.rimCol[i], t);
      cur.groundTint[i] = this.lerp(a.groundTint[i], b.groundTint[i], t);
      cur.grassTint[i] = this.lerp(a.grassTint[i], b.grassTint[i], t);
    }
    cur.keyInt = this.lerp(a.keyInt, b.keyInt, t);
    cur.ambInt = this.lerp(a.ambInt, b.ambInt, t);
    cur.rimInt = this.lerp(a.rimInt, b.rimInt, t);
    cur.shadowOpacity = this.lerp(a.shadowOpacity, b.shadowOpacity, t);
    cur.shadowRadius = this.lerp(a.shadowRadius, b.shadowRadius, t);
  }

  applyCurrentAtmosphere() {
    const at = this.currentAtmo;
    if (!at) return;
    const day = at.dayFactor;
    this.dayFactor = day;
    if (this.dayUniform) {
      this.dayUniform.value = day;
    }

    if (this.envMaterialEntries) {
      for (let i = 0; i < this.envMaterialEntries.length; i++) {
        const entry = this.envMaterialEntries[i];
        entry.mat.envMapIntensity = this.lerp(entry.nightEnv, entry.dayEnv, day);
      }
    }

    if (this.currentSkyColor && at.skyColor) {
      this.currentSkyColor.copy(at.skyColor);
      this.scene.background = this.currentSkyColor;
    }

    if (this.ambientLight) {
      this.ambientLight.color.setRGB(at.ambSky[0], at.ambSky[1], at.ambSky[2]);
      this.ambientLight.groundColor.setRGB(at.ambGround[0], at.ambGround[1], at.ambGround[2]);
      this.ambientLight.intensity = at.ambInt;
    }

    if (this.keyLight) {
      this.keyLight.color.setRGB(at.keyCol[0], at.keyCol[1], at.keyCol[2]);
      this.keyLight.intensity = at.keyInt;
      this.keyLight.position.set(at.keyPos[0], at.keyPos[1], at.keyPos[2]);
      this.keyLight.shadow.radius = at.shadowRadius;
    }

    if (this.rimLight) {
      this.rimLight.color.setRGB(at.rimCol[0], at.rimCol[1], at.rimCol[2]);
      this.rimLight.intensity = at.rimInt;
    }

    if (this.shadowMat) {
      this.shadowMat.opacity = at.shadowOpacity;
    }
    if (this.groundMat) {
      this.groundMat.uniforms.uDayFactor.value = day;
      if (this.groundMat.uniforms.uGroundTint) {
        this.groundMat.uniforms.uGroundTint.value.set(at.groundTint[0], at.groundTint[1], at.groundTint[2]);
      }
    }
    if (this.grassMat) {
      this.grassMat.uniforms.uDayFactor.value = day;
      if (this.grassMat.uniforms.uGrassTint) {
        this.grassMat.uniforms.uGrassTint.value.set(at.grassTint[0], at.grassTint[1], at.grassTint[2]);
      }
      if (this.grassMat.uniforms.uSunDir) {
        this.grassMat.uniforms.uSunDir.value.set(at.keyPos[0], at.keyPos[1], at.keyPos[2]).normalize();
      }
    }
    if (this.motesMat) {
      this.motesMat.uniforms.uNightOpacity.value = at.motesOpacity;
    }
    if (this.blurMatH) {
      this.blurMatH.uniforms.uDayFactor.value = day;
    }
    if (this.compMat) {
      this.compMat.uniforms.uDayFactor.value = day;
    }
  }

  setTimeOfDay(timeKey, opts = {}) {
    const targetPreset = this.TIME_PRESETS && this.TIME_PRESETS[timeKey];
    if (!targetPreset) return;
    const {
      animate = true,
      duration = 850,
      syncBloom = true,
      onBloomUpdate = null,
      onComplete = null
    } = opts;

    this.activeTimeKey = timeKey;
    if (this.bloomFrameId) {
      cancelAnimationFrame(this.bloomFrameId);
      this.bloomFrameId = null;
    }

    if (!animate) {
      this.atmoTransition = null;
      this.currentAtmo = this.cloneAtmoPreset(targetPreset);
      this.applyCurrentAtmosphere();
      if (syncBloom) {
        this.setProgress(targetPreset.defaultBloom);
        if (onBloomUpdate) onBloomUpdate(targetPreset.defaultBloom);
      }
      if (this.renderer && this.renderer.shadowMap) {
        this.renderer.shadowMap.needsUpdate = true;
      }
      if (onComplete) onComplete();
      return;
    }

    this.atmoTransition = {
      startTime: performance.now(),
      duration,
      fromAtmo: this.cloneAtmoPreset(this.currentAtmo),
      toAtmo: targetPreset,
      syncBloom,
      fromBloom: this.bloomProgress,
      toBloom: targetPreset.defaultBloom,
      onBloomUpdate,
      onComplete
    };
  }

  updateAtmosphere(globalP) {
    // Mantenido para compatibilidad durante animación inicial noche -> amanecer -> mediodía
    const p = Math.max(0, Math.min(1, globalP));
    if (p < 0.38) {
      const t = this.smoothstep(0.0, 0.38, p);
      this.blendIntoCurrentAtmo(this.TIME_PRESETS.noche, this.TIME_PRESETS.amanecer, t);
    } else {
      const t = this.smoothstep(0.38, 1.0, p);
      this.blendIntoCurrentAtmo(this.TIME_PRESETS.amanecer, this.TIME_PRESETS.mediodia, t);
    }
    this.applyCurrentAtmosphere();
  }

  updateCameraAngle(globalP) {
    if (!this.camera) return;
    // Posición base esférica del momento (noche/capullo <-> día/abierto) + órbita 3D libre acotada
    const camT = this.smoothstep(0.0, 0.95, globalP);
    const baseY = this.lerp(-14.6, -7.8, camT);
    const baseZ = this.lerp(7.9, 12.6, camT);
    const lookZ = this.lerp(-1.32, -0.95, camT);

    // Ajuste responsivo en móviles verticales para encuadrar toda la flor sin recortar pétalos laterales
    const aspect = this.camera.aspect || 1;
    const fitScale = aspect < 0.92 ? Math.min(1.85, 0.92 / Math.max(0.45, aspect)) : 1.0;

    const orb = this.orbit || { azimuth: 0, polarOffset: 0, distScale: 1.0 };
    const horiz = Math.abs(baseY) * fitScale;
    const dz = (baseZ - lookZ) * fitScale;
    const baseDist = Math.hypot(horiz, dz);
    const basePolar = Math.atan2(horiz, dz);

    // Acotar inclinación vertical entre vista casi cenital (~8°) y rasante baja (~74°) sin cruzar el suelo
    const polar = Math.max(0.14, Math.min(1.29, basePolar + orb.polarOffset));
    const dist = Math.max(7.2, Math.min(22.5, baseDist * orb.distScale));

    const rHoriz = dist * Math.sin(polar);
    const xCam = -rHoriz * Math.sin(orb.azimuth);
    const yCam = -rHoriz * Math.cos(orb.azimuth);
    const zCam = lookZ + dist * Math.cos(polar);

    this.camera.position.set(xCam, yCam, zCam);
    this.camera.lookAt(0, 0, lookZ);
  }

  getBasePolarAngle(globalP) {
    const camT = this.smoothstep(0.0, 0.95, globalP);
    const baseY = this.lerp(-14.6, -7.8, camT);
    const baseZ = this.lerp(7.9, 12.6, camT);
    const lookZ = this.lerp(-1.32, -0.95, camT);
    return Math.atan2(Math.abs(baseY), baseZ - lookZ);
  }

  resetOrbit() {
    if (!this.orbit) return;
    this.orbit.targetAzimuth = 0;
    this.orbit.targetPolarOffset = 0;
    this.orbit.targetDistScale = 1.0;
  }

  setProgress(p) {
    if (this.bloomFrameId) {
      cancelAnimationFrame(this.bloomFrameId);
      this.bloomFrameId = null;
    }
    this.atmoTransition = null;
    this.breathingEnabled = p >= 0.98;
    this.updateGeometry(p, 0);
  }

  playBloom(onProgressUpdate, onComplete, onTimeChange) {
    if (this.bloomFrameId) cancelAnimationFrame(this.bloomFrameId);
    this.atmoTransition = null;
    this.resetOrbit();
    this.breathingEnabled = false;
    this.activeTimeKey = 'noche';
    this.updateAtmosphere(0);
    this.updateGeometry(0, 0);
    if (onTimeChange) onTimeChange('noche');

    const duration = 3200;
    let start = null;
    let lastNotifiedKey = 'noche';

    const step = (now) => {
      if (!start) start = now;
      const raw = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - raw, 2.35);

      this.updateAtmosphere(eased);
      this.updateGeometry(eased, 0);
      if (onProgressUpdate) onProgressUpdate(eased);

      const nextKey = eased < 0.22 ? 'noche' : (eased < 0.72 ? 'amanecer' : 'mediodia');
      if (nextKey !== lastNotifiedKey) {
        lastNotifiedKey = nextKey;
        this.activeTimeKey = nextKey;
        if (onTimeChange) onTimeChange(nextKey);
      }

      if (raw < 1) {
        this.bloomFrameId = requestAnimationFrame(step);
      } else {
        this.bloomFrameId = null;
        this.breathingEnabled = true;
        this.activeTimeKey = 'mediodia';
        if (onTimeChange) onTimeChange('mediodia');
        if (onComplete) onComplete();
      }
    };

    this.bloomFrameId = requestAnimationFrame(step);
  }

  setupInteractions() {
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(-99, -99);
    this.petalMeshes = this.petalEntries.map(p => p.mesh);
    this.needsHoverRaycast = false;
    this.cursorAuraEl = document.getElementById('petal-cursor-aura');

    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none';

    const activePointers = new Map();
    let isDragging = false;
    let hasDragged = false;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;
    let lastPinchDist = null;

    const getPointerCoords = (clientX, clientY) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const hidePetalActive = () => {
      if (this.cursorAuraEl) {
        this.cursorAuraEl.classList.remove('is-active');
      }
    };

    const getPinchDist = () => {
      const pts = Array.from(activePointers.values());
      if (pts.length < 2) return null;
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    };

    dom.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 1) {
        isDragging = true;
        hasDragged = false;
        this.justDragged = false;
        downX = e.clientX;
        downY = e.clientY;
        lastX = e.clientX;
        lastY = e.clientY;
      } else if (activePointers.size === 2) {
        hasDragged = true;
        lastPinchDist = getPinchDist();
      }
    });

    dom.addEventListener('pointermove', (e) => {
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      // Pellizco 2 dedos en móvil/trackpad para zoom suave
      if (activePointers.size >= 2) {
        const curPinch = getPinchDist();
        if (curPinch && lastPinchDist && this.orbit) {
          const ratio = lastPinchDist / Math.max(10, curPinch);
          this.orbit.targetDistScale = Math.max(0.56, Math.min(1.38, this.orbit.targetDistScale * ratio));
        }
        lastPinchDist = curPinch;
        this.targetHoverId = null;
        hidePetalActive();
        return;
      }

      if (isDragging && this.orbit) {
        const totalMove = Math.hypot(e.clientX - downX, e.clientY - downY);
        if (totalMove > 5) {
          hasDragged = true;
          this.targetHoverId = null;
          hidePetalActive();
        }
        if (hasDragged) {
          const dx = e.clientX - lastX;
          const dy = e.clientY - lastY;
          this.orbit.targetAzimuth -= dx * 0.0068;
          const basePol = this.getBasePolarAngle(this.bloomProgress || 0);
          const minOff = 0.14 - basePol;
          const maxOff = 1.29 - basePol;
          this.orbit.targetPolarOffset = Math.max(
            minOff,
            Math.min(maxOff, this.orbit.targetPolarOffset - dy * 0.0052)
          );
        }
        lastX = e.clientX;
        lastY = e.clientY;
        if (hasDragged) return;
      }

      getPointerCoords(e.clientX, e.clientY);
      this.lastPointerType = e.pointerType;
      this.needsHoverRaycast = true;
    });

    const endPointer = (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) lastPinchDist = null;
      if (activePointers.size === 0) {
        if (hasDragged) {
          this.justDragged = true;
          setTimeout(() => { this.justDragged = false; }, 80);
        }
        isDragging = false;
        hasDragged = false;
      }
    };

    dom.addEventListener('pointerup', endPointer);
    dom.addEventListener('pointercancel', endPointer);

    dom.addEventListener('pointerleave', () => {
      this.needsHoverRaycast = false;
      this.targetHoverId = null;
      hidePetalActive();
    });

    // Zoom suave con rueda del mouse / trackpad
    dom.addEventListener('wheel', (e) => {
      if (!this.orbit) return;
      e.preventDefault();
      const factor = 1 + Math.max(-0.25, Math.min(0.25, e.deltaY * 0.0011));
      this.orbit.targetDistScale = Math.max(0.56, Math.min(1.38, this.orbit.targetDistScale * factor));
    }, { passive: false });

    // Doble clic en la pradera para recentrar cámara suave
    dom.addEventListener('dblclick', (e) => {
      getPointerCoords(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.petalMeshes, false);
      if (hits.length === 0) {
        this.resetOrbit();
      }
    });

    dom.addEventListener('click', (e) => {
      if (this.justDragged || this.bloomProgress < 0.25) return;
      getPointerCoords(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.petalMeshes, false);

      if (hits.length > 0 && this.onPetalClick) {
        hidePetalActive();
        this.targetHoverId = null;
        const idx = hits[0].object.userData.petalIndex;
        this.onPetalClick(idx);
      }
    });
  }

  animate() {
    requestAnimationFrame(() => this.animate());

    // Ahorro total de batería/GPU si la pestaña no está visible en la MacBook
    if (this.isTabHidden) return;
    this.frameCount = (this.frameCount || 0) + 1;

    // Suavizado de hover 3D por pétalo y sincronización del aura en shader
    let needsGeoUpdate = false;
    this.petalEntries.forEach(({ petal, mesh }) => {
      const target = this.targetHoverId === petal.id ? 1 : 0;
      const cur = this.hoverAmount[petal.id] || 0;
      if (Math.abs(target - cur) > 0.005) {
        this.hoverAmount[petal.id] = cur + (target - cur) * 0.16;
        needsGeoUpdate = true;
      }
      if (mesh.material && mesh.material.userData && mesh.material.userData.hoverUniform) {
        mesh.material.userData.hoverUniform.value = this.hoverAmount[petal.id] || 0;
      }
    });

    const elapsedSec = (performance.now() - this.clockStart) * 0.001;
    this.cloudTimeUniform.value = elapsedSec;
    if (this.shrubLeafTime) {
      this.shrubLeafTime.value = elapsedSec;
    }

    // Interpolación suave entre los 5 momentos del ciclo día-noche (sin re-render costoso)
    let isAtmoTransitioning = false;
    if (this.atmoTransition) {
      const tr = this.atmoTransition;
      const rawT = Math.min(1, (performance.now() - tr.startTime) / tr.duration);
      const easedT = rawT * rawT * (3 - 2 * rawT);
      this.blendIntoCurrentAtmo(tr.fromAtmo, tr.toAtmo, easedT);
      this.applyCurrentAtmosphere();
      if (tr.syncBloom) {
        const nextBloom = this.lerp(tr.fromBloom, tr.toBloom, easedT);
        this.bloomProgress = nextBloom;
        this.breathingEnabled = nextBloom >= 0.98;
        if (tr.onBloomUpdate) tr.onBloomUpdate(nextBloom);
      }
      isAtmoTransitioning = true;
      if (rawT >= 1) {
        const doneCb = tr.onComplete;
        this.atmoTransition = null;
        if (doneCb) doneCb();
      }
    }

    if (this.grassMat) {
      this.grassMat.uniforms.uTime.value = elapsedSec;
    }
    if (this.grassDepthTime) {
      this.grassDepthTime.value = elapsedSec;
    }
    if (this.groundMat) {
      this.groundMat.uniforms.uTime.value = elapsedSec;
    }
    if (this.motesMat) {
      this.motesMat.uniforms.uTime.value = elapsedSec;
    }

    // Raycast de hover coalescido a 1 vez por frame (evita saturar en trackpads de 120 Hz)
    if (this.needsHoverRaycast) {
      this.needsHoverRaycast = false;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.petalMeshes || [], false);
      if (hits.length > 0 && this.bloomProgress > 0.35) {
        this.targetHoverId = hits[0].object.userData.petalId;
        if (this.lastPointerType !== 'touch' && this.cursorAuraEl) {
          this.cursorAuraEl.classList.add('is-active');
        }
      } else {
        this.targetHoverId = null;
        if (this.cursorAuraEl) this.cursorAuraEl.classList.remove('is-active');
      }
    }

    // Amortiguación inercial suave de la órbita y zoom libre
    let isOrbitMoving = false;
    if (this.orbit) {
      const dAz = this.orbit.targetAzimuth - this.orbit.azimuth;
      const dPol = this.orbit.targetPolarOffset - this.orbit.polarOffset;
      const dDist = this.orbit.targetDistScale - this.orbit.distScale;
      isOrbitMoving = Math.abs(dAz) > 0.0005 || Math.abs(dPol) > 0.0005 || Math.abs(dDist) > 0.0005;
      this.orbit.azimuth += dAz * 0.14;
      this.orbit.polarOffset += dPol * 0.14;
      this.orbit.distScale += dDist * 0.14;
    }

    // Pétalos, estambres, capullos hermanos y hojas caulinares responden de forma individual al viento
    this.updateGeometry(this.bloomProgress, elapsedSec);
    this.updateLeavesWind(elapsedSec);

    // Flexión elástica muy sutil desde la raíz en el suelo activada por ráfagas (no onda constante)
    if (this.flowerPivot) {
      const stemGust = this.sampleWind(elapsedSec, 0, 0, 0.5);
      this.flowerPivot.rotation.x = stemGust.push * 0.004 + stemGust.shudder * 0.0015;
      this.flowerPivot.rotation.y = stemGust.cross * 0.0035 + stemGust.shudder * 0.0015;
    }

    // Actualizar plano de enfoque dinámico centrado exactamente en la corola del lirio
    if (this.flowerFocusTarget && this.dofUniforms) {
      this.flowerPivot.updateMatrixWorld(true);
      this.flowerFocusTarget.getWorldPosition(this._focusWorldPos);
      this.dofUniforms.uFocusDist.value = this.camera.position.distanceTo(this._focusWorldPos);
    }

    // Render escalonado sin picos: vidrio mate y sombra en frames alternos + DoF con pase rápido de solo-profundidad
    if (this.rtScene && this.postScene) {
      const isTransitioning = isAtmoTransitioning || (this.bloomProgress > 0.005 && this.bloomProgress < 0.995);
      const shouldUpdateLeafBg = isTransitioning || isOrbitMoving
        ? (this.frameCount % 3 === 0)
        : (this.frameCount % 6 === 3);

      if (this.rtLeafBg && this.leafEntries && this.leafEntries.length > 0 && shouldUpdateLeafBg) {
        for (let i = 0; i < this.leafEntries.length; i++) {
          this.leafEntries[i].mesh.visible = false;
        }
        this.renderer.setRenderTarget(this.rtLeafBg);
        this.renderer.setClearColor(this.currentSkyColor || 0x0b1424, 1);
        this.renderer.clear();
        this.renderer.render(this.scene, this.camera);
        for (let i = 0; i < this.leafEntries.length; i++) {
          this.leafEntries[i].mesh.visible = true;
        }

        this.postQuad.material = this.leafBlurH;
        this.renderer.setRenderTarget(this.rtLeafA);
        this.renderer.render(this.postScene, this.postCam);

        this.postQuad.material = this.leafBlurV;
        this.renderer.setRenderTarget(this.rtLeafB);
        this.renderer.render(this.postScene, this.postCam);
      }

      // Actualizar shadow map 1536x1536 en frames separados del vidrio mate para evitar tirones
      const shouldUpdateShadow = isTransitioning
        ? (this.frameCount % 2 === 1)
        : (this.frameCount % 5 === 1);
      if (shouldUpdateShadow) {
        this.renderer.shadowMap.needsUpdate = true;
      }
      this.renderer.setRenderTarget(this.rtScene);
      this.renderer.setClearColor(this.currentSkyColor || 0x0b1424, 1);
      this.renderer.clear();
      this.renderer.render(this.scene, this.camera);

      if (this.rtDofDepth && this.dofDownMat && this.dofMatH && this.dofMatV) {
        const hiddenPrev = [];
        for (let i = 0; i < this.dofHiddenObjs.length; i++) {
          const obj = this.dofHiddenObjs[i];
          if (obj && obj.visible) {
            obj.visible = false;
            hiddenPrev.push(obj);
          }
        }
        for (let i = 0; i < this.dofDepthSwaps.length; i++) {
          const s = this.dofDepthSwaps[i];
          s.mesh.material = s.fastMat;
        }

        this.renderer.setRenderTarget(this.rtDofDepth);
        this.renderer.setClearColor(0x000000, 1);
        this.renderer.clear();
        this.renderer.render(this.scene, this.camera);

        for (let i = 0; i < this.dofDepthSwaps.length; i++) {
          const s = this.dofDepthSwaps[i];
          s.mesh.material = s.origMat;
        }
        for (let i = 0; i < hiddenPrev.length; i++) {
          hiddenPrev[i].visible = true;
        }

        this.postQuad.material = this.dofDownMat;
        this.renderer.setRenderTarget(this.rtDofB);
        this.renderer.render(this.postScene, this.postCam);

        this.postQuad.material = this.dofMatH;
        this.renderer.setRenderTarget(this.rtDofA);
        this.renderer.render(this.postScene, this.postCam);

        this.postQuad.material = this.dofMatV;
        this.renderer.setRenderTarget(this.rtDofB);
        this.renderer.render(this.postScene, this.postCam);
      }

      this.postQuad.material = this.blurMatH;
      this.renderer.setRenderTarget(this.rtBlurA);
      this.renderer.render(this.postScene, this.postCam);

      this.postQuad.material = this.blurMatV;
      this.renderer.setRenderTarget(this.rtBlurB);
      this.renderer.render(this.postScene, this.postCam);

      this.postQuad.material = this.blurMatH2;
      this.renderer.setRenderTarget(this.rtBlurC);
      this.renderer.render(this.postScene, this.postCam);

      this.postQuad.material = this.blurMatV2;
      this.renderer.setRenderTarget(this.rtBlurD);
      this.renderer.render(this.postScene, this.postCam);

      this.postQuad.material = this.compMat;
      this.renderer.setRenderTarget(null);
      this.renderer.clear();
      this.renderer.render(this.postScene, this.postCam);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
};
