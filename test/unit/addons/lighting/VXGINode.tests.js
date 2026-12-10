import { DirectionalLight, FloatType, Mesh, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, RenderPipeline, RenderTarget, Scene, Vector3 } from 'three/webgpu';
import { mrt, normalView, packNormalToRGB, pass, sample, unpackRGBToNormal, vec4 } from 'three/tsl';
import { getSharedRenderer } from '../../src/nodes/tsl/gpu-test-utils.js';
import { vxgi } from '../../../../examples/jsm/lighting/vxgi/VXGINode.js';

const SIZE = 64; // the pixels along a side of the picture and the voxels along the longest axis of the volume
const FRAMES = 3;
const LIGHT = 3; // the intensity of the directional light
const SUN = new Vector3( - 4, 5, 3 ).normalize(); // the direction to the light

// A white floor ( x from -8 to 0, z from -4 to 4 ) and, if asked for, a white wall at its end ( x = 0, y from 0 to 8 ) are lit by a directional light and seen from
// above. Every pixel of the picture is a point of the floor, its column gives the distance to the wall and its row the distance to the middle of the floor. The volume
// covers the box of the corner, whatever the content. Returns the indirect irradiance and the ambient occlusion that the node writes, one value per pixel.

async function readEffect( renderer, wall, bounces ) {

	const scene = new Scene();
	const material = new MeshLambertMaterial( { color: 0xffffff } );
	const light = new DirectionalLight( 0xffffff, LIGHT );
	const camera = new PerspectiveCamera( 2 * Math.atan( 0.4 ) * 180 / Math.PI, 1, 0.5, 60 ); // the picture is as wide as the floor, 8 units seen from 10 units

	light.position.set( - 4, 5, 3 );

	scene.add( new Mesh( new PlaneGeometry( 8, 8 ).rotateX( - Math.PI / 2 ).translate( - 4, 0, 0 ), material ), light );

	if ( wall === true ) scene.add( new Mesh( new PlaneGeometry( 8, 8 ).rotateY( - Math.PI / 2 ).translate( 0, 4, 0 ), material ) );

	camera.position.set( - 4, 10, 0 );
	camera.up.set( 0, 0, - 1 );
	camera.lookAt( - 4, 0, 0 );

	const prePass = pass( scene, camera );
	prePass.setMRT( mrt( { output: packNormalToRGB( normalView ) } ) );

	const prePassNormal = sample( ( uv ) => unpackRGBToNormal( prePass.getTextureNode().sample( uv ) ) );
	const prePassDepth = prePass.getTextureNode( 'depth' );

	const node = vxgi( prePassDepth, prePassNormal, scene, camera, SIZE );
	node.volume.bounds.set( new Vector3( - 8, 0, - 4 ), new Vector3( 0, 8, 4 ) );
	node.bounces = bounces;
	node.useTemporalFiltering = false;

	const renderPipeline = new RenderPipeline( renderer );
	renderPipeline.outputNode = vec4( node.getGINode().r, node.getAONode().r, 0, 1 );
	renderPipeline.outputColorTransform = false;

	const target = new RenderTarget( SIZE, SIZE, { type: FloatType } );

	try {

		let pixels;

		// the first frames build the passes and the volume

		for ( let i = 0; i < FRAMES; i ++ ) {

			renderer.setRenderTarget( target );
			renderPipeline.render();
			renderer.setRenderTarget( null );

			pixels = await renderer.readRenderTargetPixelsAsync( target, 0, 0, SIZE, SIZE );

		}

		const gi = new Float32Array( SIZE * SIZE );
		const ao = new Float32Array( SIZE * SIZE );

		for ( let i = 0; i < SIZE * SIZE; i ++ ) {

			gi[ i ] = pixels[ i * 4 ];
			ao[ i ] = pixels[ i * 4 + 1 ];

		}

		return { gi, ao };

	} finally {

		renderPipeline.dispose();
		target.dispose();
		node.dispose();
		prePass.dispose();

		scene.traverse( ( object ) => {

			if ( object.isMesh === true ) object.geometry.dispose();

		} );

		material.dispose();

	}

}

// the pixels of the middle of the floor ( |z| <= 2 ) between two distances to the wall, with their position

function selectPixels( near, far ) {

	const pixels = [];

	for ( let y = 0; y < SIZE; y ++ ) {

		for ( let x = 0; x < SIZE; x ++ ) {

			const d = 8 * ( 1 - ( x + 0.5 ) / SIZE );
			const z = 4 * ( 1 - 2 * ( y + 0.5 ) / SIZE );

			if ( Math.abs( z ) <= 2 && d >= near && d < far ) pixels.push( { index: y * SIZE + x, d, z } );

		}

	}

	return pixels;

}

// the irradiance that the lit wall sends to the point of the floor at the distance d from the wall and the distance z from its middle, without occlusion: the light that
// the wall reflects, the radiance of the white wall is LIGHT * ( wall normal . SUN ) / PI, times the configuration factor of two perpendicular rectangles

function exactIndirect( d, z ) {

	const angle = ( s ) => Math.atan( ( 4 - z ) / s ) + Math.atan( ( 4 + z ) / s );
	const far = Math.sqrt( d * d + 64 );

	return LIGHT * - SUN.x * ( angle( d ) - d / far * angle( far ) ) / ( 2 * Math.PI );

}

const sum = ( values ) => values.reduce( ( total, value ) => total + value, 0 );
const mean = ( values ) => sum( values ) / values.length;

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'VXGINode', () => {

			// the volume is built by compute passes and holds 3D textures, the backend of the WebGL 2 fallback cannot do that

			const getRenderer = async () => {

				const renderer = await getSharedRenderer( 'webgpu' );

				return renderer !== null && renderer.backend.isWebGPUBackend === true ? renderer : null;

			};

			QUnit.test( 'does not light or occlude a flat surface', async ( assert ) => {

				const renderer = await getRenderer();

				if ( renderer === null ) {

					assert.ok( true, 'SKIPPED: the WebGPU backend is not available in this environment.' );
					return;

				}

				// nothing is in the way of a lone floor and nothing sends light to it, with and without the bounce that is stored in the volume

				const direct = LIGHT * SUN.y;
				const pixels = selectPixels( 1, 7 );

				for ( const bounces of [ 0, 1 ] ) {

					const { gi, ao } = await readEffect( renderer, false, bounces );
					const indirect = mean( pixels.map( ( pixel ) => gi[ pixel.index ] ) );
					const occlusion = mean( pixels.map( ( pixel ) => ao[ pixel.index ] ) );

					assert.ok( indirect <= 0.1 * direct, `A floor lit with ${ direct.toFixed( 2 ) } receives ${ indirect.toFixed( 3 ) } of indirect light with ${ bounces } bounces, expected 0` );
					assert.ok( occlusion >= 0.95, `The mean occlusion of a floor is ${ occlusion.toFixed( 3 ) } with ${ bounces } bounces, expected 1` );

				}

			} );

			QUnit.test( 'lights and occludes the floor next to a wall', async ( assert ) => {

				const renderer = await getRenderer();

				if ( renderer === null ) {

					assert.ok( true, 'SKIPPED: the WebGPU backend is not available in this environment.' );
					return;

				}

				const { gi, ao } = await readEffect( renderer, true, 0 );

				// the floor receives the light of the wall, the cones of the node collect between 60 and 120 percent of it at every distance

				for ( const [ near, far ] of [[ 0.5, 2 ], [ 2, 4 ], [ 4, 5.5 ]] ) {

					const pixels = selectPixels( near, far );
					const ratio = sum( pixels.map( ( pixel ) => gi[ pixel.index ] ) ) / sum( pixels.map( ( pixel ) => exactIndirect( pixel.d, pixel.z ) ) );

					assert.ok( ratio >= 0.6 && ratio <= 1.2, `The indirect light of the floor at ${ near } to ${ far } units from the wall is ${ ratio.toFixed( 2 ) } of the light of the wall, expected 0.6 to 1.2` );

				}

				// the crease is occluded by the wall

				const crease = mean( selectPixels( 0.25, 1 ).map( ( pixel ) => ao[ pixel.index ] ) );

				assert.ok( crease <= 0.92, `The occlusion of the floor next to the wall is ${ crease.toFixed( 3 ) }, expected below 0.92` );

			} );

		} );

	} );

} );
