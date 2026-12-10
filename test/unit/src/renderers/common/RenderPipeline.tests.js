import { RenderPipeline, RenderTarget, UnsignedByteType } from 'three/webgpu';
import { convertToTexture, rtt, vec4 } from 'three/tsl';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

import { boxBlur } from '../../../../../examples/jsm/tsl/display/boxBlur.js';

// convertToTexture() wraps an input that is not a texture in a RTT node with a render target of its own, the effects of the addons do it for their input and mark the node as intermediate:
// the application has no reference to that node, so the pipeline that renders it has to release it

const intermediate = { intermediate: true };

const outputNodes = {

	'one intermediate RTT node': () => convertToTexture( vec4( 0.5, 0.25, 0.125, 1 ), null, null, intermediate ),
	'an intermediate RTT node inside of an intermediate RTT node': () => convertToTexture( convertToTexture( vec4( 0.5, 0.25, 0.125, 1 ), null, null, intermediate ).mul( 0.5 ), null, null, intermediate ),
	'the input of boxBlur()': () => boxBlur( vec4( 0.5, 0.25, 0.125, 1 ) )

};

// a RTT node is updated once per frame of the renderer, the frame advances with the animation frames of the browser

const nextFrame = () => new Promise( ( resolve ) => requestAnimationFrame( () => requestAnimationFrame( resolve ) ) );

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'RenderPipeline', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				for ( const [ name, createOutputNode ] of Object.entries( outputNodes ) ) {

					QUnit.test( `dispose() releases the render targets of the intermediate RTT nodes in the output node: ${ name } (${ backend })`, async ( assert ) => {

						const renderer = await getSharedRenderer( backend );

						if ( renderer === null ) {

							assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
							return;

						}

						const target = new RenderTarget( 16, 16, { type: UnsignedByteType } );
						const memory = () => ( { renderTargets: renderer.info.memory.renderTargets, textures: renderer.info.memory.textures } );

						// the pipeline renders into a render target, the application builds a new output node and disposes the pipeline in every cycle

						const cycle = async () => {

							const pipeline = new RenderPipeline( renderer, createOutputNode() );
							pipeline.outputColorTransform = false;

							renderer.setRenderTarget( target );
							pipeline.render();
							renderer.setRenderTarget( null );

							await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1 );

							pipeline.dispose();

						};

						await cycle(); // creates what lives as long as the renderer

						const before = memory();

						await cycle();
						await cycle();

						assert.deepEqual( memory(), before, 'two more cycles leave no render target and no texture behind' );

						target.dispose();

					} );

					QUnit.test( `the output node can be rendered again after dispose(): ${ name } (${ backend })`, async ( assert ) => {

						const renderer = await getSharedRenderer( backend );

						if ( renderer === null ) {

							assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
							return;

						}

						const target = new RenderTarget( 16, 16, { type: UnsignedByteType } );
						const outputNode = createOutputNode();

						const render = async ( pipeline ) => {

							await nextFrame();

							renderer.setRenderTarget( target );
							pipeline.render();
							renderer.setRenderTarget( null );

							return Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1 ) );

						};

						const first = new RenderPipeline( renderer, outputNode );
						first.outputColorTransform = false;

						const before = await render( first );

						first.dispose();

						// another pipeline renders the same output node in the next frame

						const second = new RenderPipeline( renderer, outputNode );
						second.outputColorTransform = false;

						const after = await render( second );

						assert.notDeepEqual( before, [ 0, 0, 0, 0 ], 'the RTT node is drawn' );
						assert.deepEqual( after, before, 'the render target of the RTT node is allocated and drawn again, the picture is the same' );

						second.dispose();
						target.dispose();

					} );

				}

				QUnit.test( `dispose() keeps the render target of a RTT node that the application created with rtt() (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const target = new RenderTarget( 16, 16, { type: UnsignedByteType } );

					// the application keeps the reference and may use the RTT node in another pipeline, a material, ...

					const node = rtt( vec4( 0.5, 0.25, 0.125, 1 ) );

					const render = async ( pipeline ) => {

						await nextFrame();

						renderer.setRenderTarget( target );
						pipeline.render();
						renderer.setRenderTarget( null );

						return Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1 ) );

					};

					const first = new RenderPipeline( renderer, node );
					first.outputColorTransform = false;

					const before = await render( first ); // the first frame sizes the render target to the drawing buffer

					let released = false;
					node.renderTarget.addEventListener( 'dispose', () => {

						released = true;

					} );

					first.dispose();

					assert.false( released, 'the render target of the RTT node is not disposed' );

					const second = new RenderPipeline( renderer, node );
					second.outputColorTransform = false;

					assert.notDeepEqual( before, [ 0, 0, 0, 0 ], 'the RTT node is drawn' );
					assert.deepEqual( await render( second ), before, 'another pipeline draws the same picture with it' );

					second.dispose();
					node.dispose();
					target.dispose();

				} );

			}

		} );

	} );

} );
