// R21 baseline: load real GLBs in Chromium (real Workers + WASM) and record wall times, the Draco worker pipeline and optionally a main-thread CPU profile.
//   node glb-macro.cjs <codeRoot> <out.jsonl> <rounds> <cold|warm|profile> <asset[,asset...]> [textures=stub|real] [label]
// cold    : a fresh browser per round (decoder download, worker spawn, wasm compile are inside the measurement)
// warm    : one browser, one warm-up load, then <rounds> loads with a fresh GLTFLoader and the shared DRACOLoader (workers alive)
// profile : like warm, but with the V8 sampling profiler (main thread) running over the measured loads; top functions are printed
const fs = require( 'fs' );
const { withPage } = require( '/tmp/claude-0/s/109114456749/scratchpad/harness/harness.cjs' );

const [ , , codeRoot, outFile, roundsArg = '5', mode = 'warm', assetArg = 'duck.glb', textures = 'stub', label = '' ] = process.argv;
const rounds = Number( roundsArg );
const assets = assetArg.split( ',' );

const PRELUDE = `
const __recv = new Map(); let __initT = 0;
self.addEventListener( 'message', e => { const d = e.data; if ( d.type === 'init' ) __initT = performance.timeOrigin + performance.now(); else if ( d.type === 'decode' ) __recv.set( d.id, performance.timeOrigin + performance.now() ); } );
const __post = self.postMessage.bind( self );
self.postMessage = function ( m, t ) { if ( m && m.type === 'decode' ) m.__w = { recv: __recv.get( m.id ), done: performance.timeOrigin + performance.now(), init: __initT }; __post( m, t ); };
`;

function summarise( profile, topN ) {

	const nodes = new Map( profile.nodes.map( n => [ n.id, n ] ) );
	const self = new Map();
	let total = 0;
	for ( let i = 0; i < profile.samples.length; i ++ ) {

		const dt = profile.timeDeltas[ i ] / 1000;
		self.set( profile.samples[ i ], ( self.get( profile.samples[ i ] ) || 0 ) + dt );
		total += dt;

	}

	const byFn = new Map();
	const byFile = new Map();
	for ( const [ id, t ] of self ) {

		const n = nodes.get( id );
		const cf = n.callFrame;
		const file = ( cf.url || '' ).replace( /^https?:\/\/[^/]+/, '' ) || ( '(' + ( cf.functionName || 'native' ) + ')' );
		const key = ( cf.functionName || '(anon)' ) + ' ' + file + ':' + ( cf.lineNumber + 1 );
		byFn.set( key, ( byFn.get( key ) || 0 ) + t );
		const fileKey = /^\(/.test( file ) ? file : file;
		byFile.set( fileKey, ( byFile.get( fileKey ) || 0 ) + t );

	}

	const sortTop = ( m, k ) => [ ...m ].sort( ( a, b ) => b[ 1 ] - a[ 1 ] ).slice( 0, k ).map( ( [ a, b ] ) => [ a, +b.toFixed( 2 ) ] );
	return { totalMs: +total.toFixed( 1 ), fns: sortTop( byFn, topN ), files: sortTop( byFile, 14 ) };

}

( async () => {

	for ( const asset of assets ) {

		const runs = mode === 'cold' ? rounds : 1;

		for ( let r = 0; r < runs; r ++ ) {

			await withPage( { codeRoot, noInstrument: true }, async ( page ) => {

				let cdp = null;
				let profile = null;
				if ( mode === 'profile' ) {

					cdp = await page.context().newCDPSession( page );
					await cdp.send( 'Profiler.enable' );
					await cdp.send( 'Profiler.setSamplingInterval', { interval: 100 } );
					await page.exposeFunction( '__startProfile', async () => { await cdp.send( 'Profiler.start' ); } );
					await page.exposeFunction( '__stopProfile', async () => { profile = ( await cdp.send( 'Profiler.stop' ) ).profile; } );

				}

				const result = await page.evaluate( async ( { asset, rounds, mode, textures, PRELUDE } ) => {

					const NativeWorker = window.Worker;
					const NativeBlob = window.Blob;
					const wlog = [];
					window.Blob = class extends NativeBlob {

						constructor( parts, opts ) {

							if ( Array.isArray( parts ) && typeof parts[ 0 ] === 'string' && parts[ 0 ].startsWith( '/* draco decoder */' ) ) parts = [ PRELUDE, ...parts ];
							super( parts, opts );

						}

					};

					window.Worker = class extends NativeWorker {

						constructor( ...args ) {

							super( ...args );
							this.__id = wlog.filter( e => e.k === 'spawn' ).length;
							wlog.push( { k: 'spawn', w: this.__id, t: performance.timeOrigin + performance.now() } );
							this.addEventListener( 'message', e => {

								const d = e.data;
								if ( d && d.type === 'decode' ) wlog.push( { k: 'reply', w: this.__id, id: d.id, t: performance.timeOrigin + performance.now(), wk: d.__w } );

							} );

						}

						postMessage( msg, transfer ) {

							if ( msg && msg.type === 'decode' ) wlog.push( { k: 'post', w: this.__id, id: msg.id, t: performance.timeOrigin + performance.now(), bytes: msg.buffer.byteLength } );
							super.postMessage( msg, transfer );

						}

					};

					const THREE = await import( 'three' );
					const { GLTFLoader } = await import( 'three/addons/loaders/GLTFLoader.js' );
					const { DRACOLoader } = await import( 'three/addons/loaders/DRACOLoader.js' );
					const { MeshoptDecoder } = await import( 'three/addons/libs/meshopt_decoder.module.js' );

					const drc = new DRACOLoader();
					drc.setDecoderPath( '/examples/jsm/libs/draco/gltf/' );

					let longTaskMs = 0;
					try {

						new PerformanceObserver( list => { for ( const e of list.getEntries() ) longTaskMs += e.duration; } ).observe( { entryTypes: [ 'longtask' ] } );

					} catch ( e ) { /* not supported */ }

					const url = '/examples/models/gltf/' + asset;

					const stub = textures === 'stub';

					const makeLoader = () => {

						const loader = new GLTFLoader();
						loader.setDRACOLoader( drc );
						loader.setMeshoptDecoder( MeshoptDecoder );
						if ( stub ) {

							// image decoding is out of scope: every image source resolves to an empty texture (KTX2, WebP and AVIF extensions end in parser.loadImageSource as well)
							loader.setKTX2Loader( {} );
							loader.register( ( parser ) => {

								parser.loadImageSource = () => Promise.resolve( new THREE.Texture() );
								return { name: 'R21_STUB_IMAGES' };

							} );

						}

						return loader;

					};

					const dispose = ( gltf ) => {

						gltf.scene.traverse( o => { if ( o.geometry ) o.geometry.dispose(); } );

					};

					const loadOnce = async () => {

						wlog.length = 0;
						longTaskMs = 0;
						const t0 = performance.now();
						const gltf = await makeLoader().loadAsync( url );
						const total = performance.now() - t0;

						let nodes = 0, meshes = 0, skinned = 0, verts = 0, tris = 0, idx16 = 0, idx32 = 0;
						gltf.scene.traverse( o => {

							nodes ++;
							if ( o.isMesh || o.isSkinnedMesh ) {

								meshes ++; if ( o.isSkinnedMesh ) skinned ++;
								const g = o.geometry;
								verts += g.attributes.position.count;
								tris += ( g.index ? g.index.count : g.attributes.position.count ) / 3;
								if ( g.index ) { if ( g.index.array instanceof Uint16Array ) idx16 ++; else if ( g.index.array instanceof Uint32Array ) idx32 ++; }

							}

						} );

						const posts = wlog.filter( e => e.k === 'post' );
						const replies = wlog.filter( e => e.k === 'reply' );
						let dracoWall = 0, queue = 0, decode = 0, back = 0, bytes = 0;
						if ( posts.length ) {

							dracoWall = Math.max( ...replies.map( e => e.t ) ) - Math.min( ...posts.map( e => e.t ) );
							for ( const rp of replies ) {

								const po = posts.find( p => p.w === rp.w && p.id === rp.id );
								queue += rp.wk.recv - po.t; decode += rp.wk.done - rp.wk.recv; back += rp.t - rp.wk.done; bytes += po.bytes;

							}

						}

						const first = wlog.find( e => e.k === 'spawn' );
						const firstReply = replies.length ? Math.min( ...replies.map( e => e.t ) ) : 0;
						const row = {
							totalMs: +total.toFixed( 2 ), longTaskMs: +longTaskMs.toFixed( 1 ), nodes, meshes, skinned, verts, tris: Math.round( tris ), idx16, idx32,
							dracoTasks: posts.length, dracoWallMs: +dracoWall.toFixed( 2 ), dracoQueueMs: +queue.toFixed( 2 ), dracoDecodeMs: +decode.toFixed( 2 ), dracoBackMs: +back.toFixed( 2 ), dracoBytes: bytes,
							workers: wlog.filter( e => e.k === 'spawn' ).length,
							firstDecodeLatencyMs: first && firstReply ? +( firstReply - first.t ).toFixed( 1 ) : 0
						};
						dispose( gltf );
						return row;

					};

					const out = [];

					if ( mode === 'cold' ) {

						out.push( await loadOnce() );

					} else {

						await loadOnce(); // warm-up: decoder download, worker spawn + wasm compile, JIT
						await loadOnce();
						window.gc && window.gc();
						if ( window.__startProfile ) await window.__startProfile();
						for ( let i = 0; i < rounds; i ++ ) {

							out.push( await loadOnce() );
							window.gc && window.gc();

						}

						if ( window.__stopProfile ) await window.__stopProfile();

					}

					return out;

				}, { asset, rounds, mode, textures, PRELUDE } );

				if ( profile ) {

					const sum = summarise( profile, 28 );
					fs.writeFileSync( outFile.replace( /\.jsonl$/, '' ) + '.' + asset.replace( /[^A-Za-z0-9]+/g, '_' ) + '.profile.json', JSON.stringify( sum, null, 1 ) );
					console.log( `  profile total ${ sum.totalMs } ms over ${ rounds } loads` );
					for ( const [ k, v ] of sum.fns ) console.log( `    ${ String( v ).padStart( 8 ) } ms  ${ k }` );
					console.log( '  by file:' );
					for ( const [ k, v ] of sum.files ) console.log( `    ${ String( v ).padStart( 8 ) } ms  ${ k }` );

				}

				for ( const row of result ) fs.appendFileSync( outFile, JSON.stringify( { root: codeRoot, label, asset, mode, textures, ...row } ) + '\n' );
				const m = result.map( x => x.totalMs ).sort( ( a, b ) => a - b );
				console.log( `${ asset.padEnd( 34 ) } ${ mode } ${ textures } n=${ result.length } median ${ m[ m.length >> 1 ] } ms  min ${ m[ 0 ] }  workers ${ result[ 0 ].workers } tasks ${ result[ 0 ].dracoTasks } dracoWall ${ result[ 0 ].dracoWallMs } decode ${ result[ 0 ].dracoDecodeMs } idx16/32 ${ result[ 0 ].idx16 }/${ result[ 0 ].idx32 }` );

			} );

		}

	}

} )().catch( e => { console.error( e ); process.exit( 1 ); } );
