import {
	BoxGeometry, Color, DirectionalLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry,
	PointLight, RenderTarget, Scene, SpotLight, UnsignedByteType, VSMShadowMap
} from 'three/webgpu';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

const nextFrame = () => new Promise( ( resolve ) => requestAnimationFrame( () => resolve() ) );

// the number of bytes in which two pictures differ

const differing = ( a, b ) => {

	let count = 0;

	for ( let i = 0; i < a.length; i ++ ) if ( a[ i ] !== b[ i ] ) count ++;

	return count;

};

// counts the render pipelines that the backend creates ( a pipeline that replaces another one does not change the size of the cache )

const countPipelines = ( renderer ) => {

	const backend = renderer.backend;
	const createRenderPipeline = backend.createRenderPipeline;

	const counter = {

		count: 0,

		restore() {

			delete backend.createRenderPipeline;

		}

	};

	backend.createRenderPipeline = function ( ...args ) {

		counter.count ++;

		return createRenderPipeline.apply( this, args );

	};

	return counter;

};

const createLight = ( type ) => {

	let light;

	if ( type === 'point' ) {

		light = new PointLight( 0xffffff, 100 );
		light.position.set( 2, 4, 2 );

	} else if ( type === 'spot' ) {

		light = new SpotLight( 0xffffff, 100 );
		light.position.set( 2, 5, 2 );

	} else {

		light = new DirectionalLight( 0xffffff, 3 );
		light.position.set( 3, 5, 2 );

	}

	return light;

};

// a box that casts a shadow onto a ground, drawn into a render target that can be read back

class Fixture {

	constructor( renderer, { light = 'directional', shadows = true, autoUpdate = true } = {} ) {

		this.renderer = renderer;
		this.size = 64;

		this.target = new RenderTarget( this.size, this.size, { type: UnsignedByteType } );

		this.scene = new Scene();
		this.scene.background = new Color( 0x335577 );

		this.light = createLight( light );
		this.light.castShadow = shadows;
		this.light.shadow.mapSize.set( 128, 128 );
		this.light.shadow.autoUpdate = autoUpdate;
		this.scene.add( this.light );

		this.box = new Mesh( new BoxGeometry( 1, 1, 1 ), new MeshStandardMaterial( { color: 0xcc6633 } ) );
		this.box.position.y = 0.5;
		this.box.castShadow = true;
		this.box.receiveShadow = true;
		this.scene.add( this.box );

		this.ground = new Mesh( new PlaneGeometry( 6, 6 ), new MeshStandardMaterial( { color: 0x888888 } ) );
		this.ground.rotation.x = - Math.PI / 2;
		this.ground.receiveShadow = true;
		this.scene.add( this.ground );

		this.camera = new PerspectiveCamera( 50, 1, 0.1, 100 );
		this.camera.position.set( 0, 3, 5 );
		this.camera.lookAt( 0, 0, 0 );

		renderer.setRenderTarget( this.target );

	}

	async compile() {

		this.renderer.setRenderTarget( this.target );

		await this.renderer.compileAsync( this.scene, this.camera );

	}

	async read() {

		const pixels = await this.renderer.readRenderTargetPixelsAsync( this.target, 0, 0, this.size, this.size );

		return new Uint8Array( pixels.buffer, pixels.byteOffset, pixels.byteLength );

	}

	// the pictures of the first frames, each rendered in an animation frame of its own

	async pictures( count = 2 ) {

		const pictures = [];

		for ( let i = 0; i < count; i ++ ) {

			await nextFrame();

			this.renderer.setRenderTarget( this.target );
			this.renderer.render( this.scene, this.camera );

			pictures.push( await this.read() );

		}

		return pictures;

	}

	dispose() {

		this.renderer.setRenderTarget( null );

		this.target.dispose();

		this.light.shadow.dispose();
		this.box.geometry.dispose();
		this.box.material.dispose();
		this.ground.geometry.dispose();
		this.ground.material.dispose();

	}

}

// the lights and shadow maps that the tests cover: [ light, shadow map type, autoUpdate ]

const SHADOWS = [
	[ 'directional', PCFShadowMap, true ],
	[ 'spot', PCFShadowMap, true ],
	[ 'point', PCFShadowMap, true ],
	[ 'directional', VSMShadowMap, true ],
	[ 'spot', VSMShadowMap, true ],
	[ 'directional', PCFShadowMap, false ]
];

const describe = ( [ light, type, autoUpdate ] ) => `${ light } light, ${ type === VSMShadowMap ? 'VSM' : 'PCF' } shadow map${ autoUpdate ? '' : ', autoUpdate off' }`;

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'Renderer', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				const test = ( name, callback ) => {

					QUnit.test( `compileAsync(): ${ name } (${ backend })`, async ( assert ) => {

						const renderer = await getSharedRenderer( backend );

						if ( renderer === null ) {

							assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
							return;

						}

						// the renderer is shared with the other tests

						const { enabled, type } = renderer.shadowMap;
						const pipelines = countPipelines( renderer );

						// what the renderer has created: render objects and render pipelines

						const created = () => ( { renderObjects: renderer._objects._renderObjects.size, pipelines: pipelines.count } );

						renderer.shadowMap.enabled = true;

						try {

							await callback( assert, renderer, created );

						} finally {

							pipelines.restore();

							renderer.shadowMap.enabled = enabled;
							renderer.shadowMap.type = type;
							renderer.setRenderTarget( null );

						}

					} );

				};

				test( 'the first render() creates nothing that the shadow pass needs', async ( assert, renderer, created ) => {

					for ( const shadow of SHADOWS ) {

						renderer.shadowMap.type = shadow[ 1 ];

						const fixture = new Fixture( renderer, { light: shadow[ 0 ], autoUpdate: shadow[ 2 ] } );

						await fixture.compile();

						const compiled = created();

						renderer.render( fixture.scene, fixture.camera );

						assert.deepEqual( created(), compiled, `${ describe( shadow ) }: no render object and no pipeline is created by render()` );

						fixture.dispose();

					}

				} );

				test( 'a picture rendered after it equals the one rendered without it', async ( assert, renderer ) => {

					for ( const shadow of SHADOWS ) {

						renderer.shadowMap.type = shadow[ 1 ];

						const options = { light: shadow[ 0 ], autoUpdate: shadow[ 2 ] };

						const compiled = new Fixture( renderer, options );
						const control = new Fixture( renderer, options );
						const unshadowed = new Fixture( renderer, { ...options, shadows: false } );

						await compiled.compile();

						const a = await compiled.pictures();
						const b = await control.pictures();
						const c = await unshadowed.pictures( 1 );

						assert.ok( differing( b[ 0 ], c[ 0 ] ) > 20, `${ describe( shadow ) }: the shadow is in the picture` );
						assert.strictEqual( differing( a[ 0 ], b[ 0 ] ), 0, `${ describe( shadow ) }: first frame` );
						assert.strictEqual( differing( a[ 1 ], b[ 1 ] ), 0, `${ describe( shadow ) }: second frame` );

						compiled.dispose();
						control.dispose();
						unshadowed.dispose();

					}

				} );

				test( 'precompiles the shadow map of a light once for all objects that receive it', async ( assert, renderer ) => {

					renderer.shadowMap.type = PCFShadowMap;

					const fixture = new Fixture( renderer );

					let calls = 0;

					fixture.box.onBeforeShadow = () => calls ++;

					// the box and the ground receive the shadow

					await fixture.compile();

					assert.strictEqual( calls, 1, 'the shadow is updated once by compileAsync()' );

					await nextFrame();

					renderer.render( fixture.scene, fixture.camera );

					assert.strictEqual( calls, 2, 'and once by the first render()' );

					fixture.dispose();

				} );

				test( 'draws nothing and leaves the renderer and the scene as they were', async ( assert, renderer ) => {

					renderer.shadowMap.type = VSMShadowMap;

					const fixture = new Fixture( renderer, { light: 'point' } );

					const clearColor = new Color();
					const state = () => ( {
						renderTarget: renderer.getRenderTarget(),
						mrt: renderer.getMRT(),
						renderObjectFunction: renderer.getRenderObjectFunction(),
						autoClear: renderer.autoClear,
						clearColor: renderer.getClearColor( clearColor ).getHex(),
						clearAlpha: renderer.getClearAlpha(),
						activeCubeFace: renderer.getActiveCubeFace(),
						activeMipmapLevel: renderer.getActiveMipmapLevel(),
						overrideMaterial: fixture.scene.overrideMaterial,
						background: fixture.scene.background
					} );

					renderer.setRenderTarget( fixture.target );

					const before = state();

					await fixture.compile();

					const after = state();

					for ( const key of Object.keys( before ) ) {

						assert.strictEqual( after[ key ], before[ key ], `${ key } is the same` );

					}

					const pixels = await fixture.read();

					assert.strictEqual( pixels.reduce( ( sum, value ) => sum + value, 0 ), 0, 'the render target is untouched' );

					// a render() after it draws

					await nextFrame();

					renderer.render( fixture.scene, fixture.camera );

					const picture = await fixture.read();

					assert.ok( differing( picture, pixels ) > 0.9 * picture.length / 4, 'render() draws the scene' );

					fixture.dispose();

				} );

				test( 'uses the depth and stencil buffers of the render target', async ( assert, renderer, created ) => {

					const target = new RenderTarget( 32, 32, { depthBuffer: false, type: UnsignedByteType } );
					const mesh = new Mesh( new BoxGeometry( 1, 1, 1 ), new MeshBasicMaterial() );

					const scene = new Scene();
					scene.add( mesh );

					const camera = new PerspectiveCamera( 50, 1, 0.1, 100 );
					camera.position.set( 0, 0, 4 );

					renderer.setRenderTarget( target );

					await renderer.compileAsync( scene, camera );

					const compiled = created();

					renderer.render( scene, camera );

					assert.deepEqual( created(), compiled, 'no render object and no pipeline is created by render()' );

					renderer.setRenderTarget( null );

					target.dispose();
					mesh.geometry.dispose();
					mesh.material.dispose();

				} );

			}

		} );

	} );

} );
