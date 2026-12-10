import { BoxGeometry, Color, FloatType, Mesh, MeshLambertMaterial, OrthographicCamera, PerspectiveCamera, PlaneGeometry, PointLight, RenderTarget, Scene, SpotLight } from 'three/webgpu';
import { getSharedRenderer } from '../../src/nodes/tsl/gpu-test-utils.js';
import { ClusteredLighting } from '../../../../examples/jsm/lighting/ClusteredLighting.js';

const FRAMES = 3;
const TILE_SIZE = 16;

// A white floor and a few boxes are lit by a grid of point lights, four spot lights and a point light without range. The lights reach a few of their neighbours,
// so every cluster holds some of the lights but none holds all.

function createScene() {

	const scene = new Scene();
	const material = new MeshLambertMaterial( { color: 0xffffff } );

	scene.add( new Mesh( new PlaneGeometry( 30, 30 ).rotateX( - Math.PI / 2 ), material ) );

	for ( let i = 0; i < 6; i ++ ) {

		const box = new Mesh( new BoxGeometry( 1.5, 1 + i % 3, 1.5 ), material );
		box.position.set( ( i % 3 - 1 ) * 7, 0.5 + ( i % 3 ) * 0.5, ( Math.floor( i / 3 ) - 0.5 ) * 8 );
		scene.add( box );

	}

	for ( let i = 0; i < 36; i ++ ) {

		const light = new PointLight( new Color().setHSL( i / 36, 0.7, 0.6 ), 10 + ( i % 5 ) * 4, 3.5 + i % 3, 2 );
		light.position.set( ( i % 6 - 2.5 ) * 4.4, 0.6 + ( i % 4 ) * 0.5, ( Math.floor( i / 6 ) - 2.5 ) * 4.4 );
		scene.add( light );

	}

	for ( let i = 0; i < 4; i ++ ) {

		const light = new SpotLight( 0xffffff, 150, 14, Math.PI / 6, 0.4, 2 );
		light.position.set( ( i % 2 - 0.5 ) * 20, 6, ( Math.floor( i / 2 ) - 0.5 ) * 20 );
		light.target.position.set( light.position.x * 0.4, 0, light.position.z * 0.4 );
		scene.add( light, light.target );

	}

	const unbounded = new PointLight( 0xffffff, 4, 0, 2 );
	unbounded.position.set( 2, 3, - 2 );
	scene.add( unbounded );

	// another one far behind the far plane of the cameras, it lights the whole scene as well, if a case asks for it

	const far = new PointLight( 0xffcc99, 4 * 300 * 300, 0, 2 );
	far.position.set( 0, 40, - 300 );
	far.name = 'far';
	far.visible = false;
	scene.add( far );

	return scene;

}

function disposeScene( scene ) {

	scene.traverse( ( object ) => {

		if ( object.isMesh === true ) {

			object.geometry.dispose();
			object.material.dispose();

		}

	} );

}

// the cameras look at the middle of the floor from above

function createCamera( aspect, orthographic, near = 0.5 ) {

	const camera = orthographic ? new OrthographicCamera( - 14, 14, 14 / aspect, - 14 / aspect, near, 60 ) : new PerspectiveCamera( 50, aspect, near, 60 );

	camera.position.set( 0, 12, 14 );
	camera.lookAt( 0, 0, 0 );
	camera.updateMatrixWorld();

	return camera;

}

// every case renders the views, in the order of the array, into the same render target ( [ x, y, width, height ] from the top left corner )

function createCases() {

	const perspective = ( viewport ) => ( { viewport, camera: createCamera( viewport[ 2 ] / viewport[ 3 ], false ) } );
	const orthographic = ( viewport, near ) => ( { viewport, camera: createCamera( viewport[ 2 ] / viewport[ 3 ], true, near ) } );

	const offset = perspective( [ 0, 0, 64, 48 ] );
	offset.camera.setViewOffset( 128, 96, 56, 40, 64, 48 );

	const second = perspective( [ 24, 0, 40, 48 ] );
	second.camera.position.set( - 10, 8, - 12 );
	second.camera.lookAt( 0, 0, 0 );
	second.camera.updateMatrixWorld();

	return [
		{ name: 'a view of the whole framebuffer', width: 64, height: 48, views: [ perspective( [ 0, 0, 64, 48 ] ) ] },
		{ name: 'a framebuffer that is no multiple of the tile size', width: 56, height: 40, views: [ perspective( [ 0, 0, 56, 40 ] ) ] },
		{ name: 'a viewport', width: 64, height: 48, views: [ perspective( [ 30, 14, 28, 26 ] ) ] },
		{ name: 'a viewport of a framebuffer that is no multiple of the tile size', width: 56, height: 40, views: [ perspective( [ 27, 13, 25, 21 ] ) ] },
		{ name: 'two viewports of two cameras', width: 64, height: 48, views: [ perspective( [ 0, 0, 24, 48 ] ), second ] },
		{ name: 'an off-axis frustum', width: 64, height: 48, views: [ offset ] },
		{ name: 'an orthographic camera', width: 64, height: 48, views: [ orthographic( [ 0, 0, 64, 48 ], 0.5 ) ] },
		{ name: 'an orthographic camera with a negative near plane', width: 64, height: 48, views: [ orthographic( [ 0, 0, 64, 48 ], - 20 ) ] },
		{ name: 'an orthographic viewport', width: 64, height: 48, views: [ orthographic( [ 30, 14, 28, 26 ], 0.5 ) ] },
		{ name: 'a light without range behind the far plane', width: 64, height: 48, views: [ perspective( [ 0, 0, 64, 48 ] ) ], far: true }
	];

}

async function render( renderer, scene, { width, height, views, far = false } ) {

	const target = new RenderTarget( width, height, { type: FloatType } );
	const autoClear = renderer.autoClear;

	scene.getObjectByName( 'far' ).visible = far;

	try {

		renderer.autoClear = false;
		renderer.setRenderTarget( target );

		for ( let frame = 0; frame < FRAMES; frame ++ ) {

			target.viewport.set( 0, 0, width, height );
			renderer.clear();

			for ( const { viewport, camera } of views ) {

				target.viewport.set( ...viewport );
				renderer.render( scene, camera );

			}

		}

		return await renderer.readRenderTargetPixelsAsync( target, 0, 0, width, height );

	} finally {

		renderer.setRenderTarget( null );
		renderer.autoClear = autoClear;
		target.dispose();

	}

}

// the pixels of a picture that differ from the same pixel of the reference

function compare( reference, pixels ) {

	let differing = 0;
	let largest = 0;

	for ( let i = 0; i < reference.length; i += 4 ) {

		let differs = false;

		for ( let c = 0; c < 3; c ++ ) {

			const difference = Math.abs( pixels[ i + c ] - reference[ i + c ] );

			largest = Math.max( largest, difference );
			if ( difference > 1e-3 + 1e-3 * Math.abs( reference[ i + c ] ) ) differs = true;

		}

		if ( differs === true ) differing ++;

	}

	return { differing, largest, total: reference.length / 4 };

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'ClusteredLighting', () => {

			QUnit.test( 'lights like the default lighting', async ( assert ) => {

				for ( const backend of [ 'webgpu', 'webgl' ] ) {

					const renderer = await getSharedRenderer( backend );

					// without WebGPU the first renderer uses the backend of the second one

					if ( renderer === null || ( backend === 'webgpu' && renderer.backend.isWebGPUBackend !== true ) ) {

						assert.ok( true, `SKIPPED: the ${ backend } backend is not available in this environment.` );
						continue;

					}

					const scene = createScene();
					const cases = createCases();
					const lighting = renderer.lighting;
					const clustered = new ClusteredLighting( 64, TILE_SIZE, 8, 48 );

					try {

						const references = [];

						for ( const testCase of cases ) references.push( await render( renderer, scene, testCase ) );

						renderer.lighting = clustered;

						for ( let i = 0; i < cases.length; i ++ ) {

							const { differing, largest, total } = compare( references[ i ], await render( renderer, scene, cases[ i ] ) );

							assert.strictEqual( differing, 0, `${ backend }, ${ cases[ i ].name }: ${ differing } of ${ total } pixels differ from the default lighting, the largest difference is ${ largest.toFixed( 3 ) }` );

						}

					} finally {

						renderer.lighting = lighting;
						clustered.dispose();
						disposeScene( scene );

					}

				}

			} );

		} );

	} );

} );
