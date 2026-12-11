// Injected before any page script. Scratchpad-only; never committed to the repo.
// Counts GPU resource creation/deletion (WebGL2 + WebGPU) and API calls so lifecycle tests can
// assert "live resources after dispose" instead of guessing.
( () => {

	const H = window.__H = {};

	// ------------------------------------------------------------------ WebGL
	const GL_TYPES = [ 'Buffer', 'Texture', 'Framebuffer', 'Renderbuffer', 'Program', 'Shader', 'VertexArray', 'Sampler', 'Query', 'TransformFeedback' ];
	const created = {}, deleted = {}, calls = {}, bytes = { bufferData: 0, bufferSubData: 0, texImage: 0, texSubImage: 0 };
	for ( const t of GL_TYPES ) { created[ t ] = 0; deleted[ t ] = 0; }

	const everDeleted = new WeakSet();
	const liveObjects = {}; // type -> Map(object -> stack)   (strong refs, only while stack tracking is on)
	for ( const t of GL_TYPES ) liveObjects[ t ] = new Map();
	H.trackStacks = false;

	function patchGL( proto ) {

		if ( ! proto ) return;

		for ( const name of Object.getOwnPropertyNames( proto ) ) {

			const desc = Object.getOwnPropertyDescriptor( proto, name );
			if ( typeof desc.value !== 'function' || name === 'constructor' ) continue;
			const orig = desc.value;

			let wrapper;
			const createMatch = /^create(Buffer|Texture|Framebuffer|Renderbuffer|Program|Shader|VertexArray|Sampler|Query|TransformFeedback)$/.exec( name );
			const deleteMatch = /^delete(Buffer|Texture|Framebuffer|Renderbuffer|Program|Shader|VertexArray|Sampler|Query|TransformFeedback)$/.exec( name );

			if ( createMatch ) {

				const type = createMatch[ 1 ];
				wrapper = function ( ...args ) {

					calls[ name ] = ( calls[ name ] | 0 ) + 1;
					const obj = orig.apply( this, args );
					if ( obj ) {

						created[ type ] ++;
						if ( H.trackStacks ) liveObjects[ type ].set( obj, new Error().stack );

					}
					return obj;

				};

			} else if ( deleteMatch ) {

				const type = deleteMatch[ 1 ];
				wrapper = function ( obj ) {

					calls[ name ] = ( calls[ name ] | 0 ) + 1;
					if ( obj && ! everDeleted.has( obj ) ) {

						everDeleted.add( obj );
						deleted[ type ] ++;
						liveObjects[ type ].delete( obj );

					}
					return orig.call( this, obj );

				};

			} else if ( name === 'bufferData' ) {

				wrapper = function ( ...args ) {

					calls[ name ] = ( calls[ name ] | 0 ) + 1;
					const d = args[ 1 ];
					bytes.bufferData += typeof d === 'number' ? d : ( d && d.byteLength ) || 0;
					return orig.apply( this, args );

				};

			} else if ( name === 'bufferSubData' ) {

				wrapper = function ( ...args ) {

					calls[ name ] = ( calls[ name ] | 0 ) + 1;
					const d = args[ 2 ];
					bytes.bufferSubData += ( d && d.byteLength ) || 0;
					return orig.apply( this, args );

				};

			} else {

				wrapper = function ( ...args ) {

					calls[ name ] = ( calls[ name ] | 0 ) + 1;
					return orig.apply( this, args );

				};

			}

			Object.defineProperty( wrapper, 'name', { value: name } );
			Object.defineProperty( proto, name, { ...desc, value: wrapper } );

		}

	}

	patchGL( window.WebGL2RenderingContext && WebGL2RenderingContext.prototype );
	patchGL( window.WebGLRenderingContext && WebGLRenderingContext.prototype );

	const clone = ( o ) => JSON.parse( JSON.stringify( o ) );

	H.glSnapshot = () => {

		const live = {};
		for ( const t of GL_TYPES ) live[ t ] = created[ t ] - deleted[ t ];
		return { live, created: clone( created ), deleted: clone( deleted ), calls: clone( calls ), bytes: clone( bytes ) };

	};

	H.glLive = () => H.glSnapshot().live;
	H.liveGLObjects = ( type ) => [ ...liveObjects[ type ].values() ];
	H.resetGLCalls = () => { for ( const k of Object.keys( calls ) ) delete calls[ k ]; for ( const k of Object.keys( bytes ) ) bytes[ k ] = 0; };

	// ----------------------------------------------------------------- WebGPU
	const FORMAT_BYTES = {
		'r8unorm': 1, 'r8snorm': 1, 'r8uint': 1, 'r8sint': 1, 'rg8unorm': 2, 'rg8snorm': 2, 'rg8uint': 2, 'rg8sint': 2,
		'rgba8unorm': 4, 'rgba8unorm-srgb': 4, 'rgba8snorm': 4, 'rgba8uint': 4, 'rgba8sint': 4, 'bgra8unorm': 4, 'bgra8unorm-srgb': 4,
		'r16uint': 2, 'r16sint': 2, 'r16float': 2, 'rg16uint': 4, 'rg16sint': 4, 'rg16float': 4, 'rgba16uint': 8, 'rgba16sint': 8, 'rgba16float': 8,
		'r32uint': 4, 'r32sint': 4, 'r32float': 4, 'rg32uint': 8, 'rg32sint': 8, 'rg32float': 8, 'rgba32uint': 16, 'rgba32sint': 16, 'rgba32float': 16,
		'rgb10a2unorm': 4, 'rg11b10ufloat': 4, 'rgb9e5ufloat': 4,
		'depth16unorm': 2, 'depth24plus': 4, 'depth24plus-stencil8': 4, 'depth32float': 4, 'depth32float-stencil8': 5, 'stencil8': 1
	};

	const gpuCreated = {}, gpuDestroyed = { buffers: 0, textures: 0, querySets: 0 };
	const liveBuf = new Map(), liveTex = new Map(), liveQuery = new Map();
	H.gpuAvailable = typeof window.GPUDevice !== 'undefined';

	function texBytes( d ) {

		const bpt = FORMAT_BYTES[ d.format ] || 4;
		const size = d.size;
		const w = size.width !== undefined ? size.width : size[ 0 ];
		const h = size.height !== undefined ? size.height : ( size[ 1 ] || 1 );
		const layers = size.depthOrArrayLayers !== undefined ? size.depthOrArrayLayers : ( size[ 2 ] || 1 );
		const mips = d.mipLevelCount || 1;
		const is3D = d.dimension === '3d';
		let total = 0;
		for ( let m = 0; m < mips; m ++ ) {

			const mw = Math.max( 1, w >> m ), mh = Math.max( 1, h >> m ), ml = is3D ? Math.max( 1, layers >> m ) : layers;
			total += mw * mh * ml * bpt;

		}
		return total * ( d.sampleCount || 1 );

	}

	if ( H.gpuAvailable ) {

		const countOnly = [ 'createBindGroup', 'createBindGroupLayout', 'createPipelineLayout', 'createRenderPipeline', 'createComputePipeline',
			'createRenderPipelineAsync', 'createComputePipelineAsync', 'createShaderModule', 'createSampler', 'createCommandEncoder', 'createRenderBundleEncoder' ];

		const proto = GPUDevice.prototype;

		for ( const name of countOnly ) {

			const orig = proto[ name ];
			if ( typeof orig !== 'function' ) continue;
			proto[ name ] = function ( ...args ) { gpuCreated[ name ] = ( gpuCreated[ name ] | 0 ) + 1; return orig.apply( this, args ); };

		}

		const origCreateBuffer = proto.createBuffer;
		proto.createBuffer = function ( desc ) {

			gpuCreated.createBuffer = ( gpuCreated.createBuffer | 0 ) + 1;
			const b = origCreateBuffer.call( this, desc );
			liveBuf.set( b, { size: desc.size, label: desc.label || '', stack: H.trackStacks ? new Error().stack : '' } );
			return b;

		};

		const origCreateTexture = proto.createTexture;
		proto.createTexture = function ( desc ) {

			gpuCreated.createTexture = ( gpuCreated.createTexture | 0 ) + 1;
			const t = origCreateTexture.call( this, desc );
			liveTex.set( t, { bytes: texBytes( desc ), label: desc.label || '', format: desc.format, stack: H.trackStacks ? new Error().stack : '' } );
			return t;

		};

		const origCreateQuerySet = proto.createQuerySet;
		proto.createQuerySet = function ( desc ) {

			gpuCreated.createQuerySet = ( gpuCreated.createQuerySet | 0 ) + 1;
			const q = origCreateQuerySet.call( this, desc );
			liveQuery.set( q, { label: desc.label || '' } );
			return q;

		};

		const origBufferDestroy = GPUBuffer.prototype.destroy;
		GPUBuffer.prototype.destroy = function () { if ( liveBuf.delete( this ) ) gpuDestroyed.buffers ++; return origBufferDestroy.call( this ); };

		const origTexDestroy = GPUTexture.prototype.destroy;
		GPUTexture.prototype.destroy = function () { if ( liveTex.delete( this ) ) gpuDestroyed.textures ++; return origTexDestroy.call( this ); };

		if ( window.GPUQuerySet ) {

			const origQDestroy = GPUQuerySet.prototype.destroy;
			GPUQuerySet.prototype.destroy = function () { if ( liveQuery.delete( this ) ) gpuDestroyed.querySets ++; return origQDestroy.call( this ); };

		}

		const origCreateView = GPUTexture.prototype.createView;
		GPUTexture.prototype.createView = function ( ...a ) { gpuCreated.createView = ( gpuCreated.createView | 0 ) + 1; return origCreateView.apply( this, a ); };

	}

	H.gpuSnapshot = () => {

		let bufferBytes = 0, textureBytes = 0;
		for ( const v of liveBuf.values() ) bufferBytes += v.size;
		for ( const v of liveTex.values() ) textureBytes += v.bytes;
		return {
			live: { buffers: liveBuf.size, bufferBytes, textures: liveTex.size, textureBytes, querySets: liveQuery.size },
			created: clone( gpuCreated ), destroyed: clone( gpuDestroyed )
		};

	};

	H.liveGPUBuffers = () => [ ...liveBuf.values() ];
	H.liveGPUTextures = () => [ ...liveTex.values() ];
	H.resetGPUCreated = () => { for ( const k of Object.keys( gpuCreated ) ) delete gpuCreated[ k ]; };

	// ---------------------------------------------------------------- helpers
	H.sleep = ( ms = 0 ) => new Promise( r => setTimeout( r, ms ) );
	H.raf = () => new Promise( r => requestAnimationFrame( () => r() ) );

	H.gc = async () => {

		for ( let i = 0; i < 4; i ++ ) { if ( window.gc ) window.gc(); await H.sleep( 20 ); }

	};

	const probes = new Map(); let probeId = 0;
	H.probe = ( obj ) => { const id = ++ probeId; probes.set( id, new WeakRef( obj ) ); return id; };
	H.alive = async ( id ) => { await H.gc(); const r = probes.get( id ); return !! ( r && r.deref() ); };

	H.errors = [];
	window.addEventListener( 'error', e => H.errors.push( String( e.message ) ) );
	window.addEventListener( 'unhandledrejection', e => H.errors.push( 'unhandledrejection: ' + String( e.reason && e.reason.message || e.reason ) ) );

} )();
