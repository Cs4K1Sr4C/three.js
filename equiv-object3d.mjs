// node equiv-object3d.mjs <baseRoot> <candRoot> [seeds]
// Random scene graphs and random schedules of changes and updates, run on the baseline and on the candidate, all local and world matrices compared bit for bit.
//  default : the flag is never set on the candidate, nothing is marked: the results have to be the same at every point, partial updates included
//  flagged, no partial updates : branches are flagged on the candidate and every change inside a flagged branch marks the outermost flagged object ( the contract ): the results have to be the same as the baseline
//  flagged, partial updates : the same, with random updateWorldMatrix( up, down ) calls on random objects in between ( getWorldPosition() and friends ). A partial update that clears the mark
//    of a non-automatic object leaves its other descendants stale, in the baseline and in the candidate alike. So that only what the flag can influence is compared, only objects inside of the
//    flagged branches change in this mode, and the candidate is compared with a forced update of the baseline code: the update of the scene after the marks must be complete
const [ , , baseRoot, candRoot, seedsArg = '300', modesArg = '123' ] = process.argv;
const A = await import( baseRoot + '/src/Three.Core.js' );
const B = await import( candRoot + '/src/Three.Core.js' );

function lcg( seed ) { let s = seed >>> 0; return () => { s = ( s * 1664525 + 1013904223 ) >>> 0; return s / 4294967296; }; }

function run( seed, flagged, partial ) {

	const reference = flagged && partial; // the baseline side is updated with force at the points of comparison
	const r = lcg( seed * 7919 + ( flagged ? 1 : 0 ) + ( partial ? 0 : 2 ) );
	const count = 20 + ( r() * 260 | 0 );
	const spec = [];
	for ( let i = 0; i < count; i ++ ) spec.push( { parent: i === 0 ? - 1 : ( r() < 0.5 ? i - 1 - ( r() * Math.min( i - 1, 3 ) | 0 ) : ( r() * i | 0 ) ), pos: [ r() * 20 - 10, r() * 20 - 10, r() * 20 - 10 ], rot: [ r() * 6, r() * 6, r() * 6 ], scale: [ 0.5 + r(), 0.5 + r(), 0.5 + r() ], auto: r() < 0.7, flag: flagged && i > 0 && r() < 0.12 } );

	// the ancestors of a flagged object do not update their own matrices ( the contract )
	if ( flagged ) for ( let i = 0; i < count; i ++ ) if ( spec[ i ].flag ) for ( let p = i; p >= 0; p = spec[ p ].parent ) spec[ p ].auto = false;

	const worlds = [ A, B ].map( ( T, side ) => {

		const objects = spec.map( s => {

			const o = new T.Object3D();
			o.position.set( ...s.pos ); o.rotation.set( ...s.rot ); o.scale.set( ...s.scale );
			o.matrixAutoUpdate = s.auto;
			return o;

		} );

		spec.forEach( ( s, i ) => { if ( s.parent >= 0 ) objects[ s.parent ].add( objects[ i ] ); } );
		objects[ 0 ].updateMatrixWorld( true );
		if ( flagged && side === 1 ) spec.forEach( ( s, i ) => { if ( s.flag ) objects[ i ].matrixChildrenAutoUpdate = false; } );
		return { objects, T };

	} );

	const parentOf = spec.map( s => s.parent ); // grows with the added objects
	const flagOf = spec.map( s => s.flag );
	const outermost = i => { let found = - 1; for ( let p = i; p >= 0; p = parentOf[ p ] ) if ( flagOf[ p ] ) found = p; return found; };
	const mark = i => { if ( flagged ) { const f = outermost( i ); if ( f >= 0 ) worlds[ 1 ].objects[ f ].matrixWorldNeedsUpdate = true; } };
	const alive = new Array( count ).fill( true );

	let compared = 0, differences = 0, first = null;

	const compare = ( what ) => {

		const [ a, b ] = worlds;
		for ( let i = 0; i < a.objects.length; i ++ ) {

			if ( ! alive[ i ] ) continue;
			const x = a.objects[ i ], y = b.objects[ i ];
			for ( const key of [ 'matrix', 'matrixWorld' ] ) for ( let k = 0; k < 16; k ++ ) {

				compared ++;
				if ( ! Object.is( x[ key ].elements[ k ], y[ key ].elements[ k ] ) ) { differences ++; if ( first === null ) first = { seed, flagged, what, object: i, key, k, base: x[ key ].elements[ k ], cand: y[ key ].elements[ k ] }; }

			}

			if ( ! flagged && x.matrixWorldNeedsUpdate !== y.matrixWorldNeedsUpdate ) { differences ++; if ( first === null ) first = { seed, flagged, what: what + ' (matrixWorldNeedsUpdate)', object: i }; }

		}

	};

	const both = f => worlds.map( w => f( w.objects, w.T ) );

	for ( let step = 0; step < 60; step ++ ) {

		const n = 1 + ( r() * 4 | 0 );
		for ( let c = 0; c < n; c ++ ) {

			const op = r(), i = r() * parentOf.length | 0;
			if ( ! alive[ i ] ) continue;
			if ( reference && outermost( i ) < 0 ) continue; // only the flagged branches change, the rest of the scene stays as it was built
			if ( op < 0.45 ) { // move, rotate or scale an object

				const v = [ r() * 20 - 10, r() * 20 - 10, r() * 20 - 10 ], q = r();
				both( ( o ) => { if ( q < 0.5 ) o[ i ].position.set( ...v ); else if ( q < 0.8 ) o[ i ].rotation.set( v[ 0 ] / 3, v[ 1 ] / 3, v[ 2 ] / 3 ); else o[ i ].scale.set( 1 + v[ 0 ] / 20, 1 + v[ 1 ] / 20, 1 + v[ 2 ] / 20 ); } );
				if ( ! worlds[ 0 ].objects[ i ].matrixAutoUpdate ) both( o => o[ i ].updateMatrix() );
				mark( i );

			} else if ( op < 0.6 ) { // add an object

				const v = [ r() * 20 - 10, r() * 20 - 10, r() * 20 - 10 ], auto = r() < 0.7;
				both( ( o, T ) => { const x = new T.Object3D(); x.position.set( ...v ); x.matrixAutoUpdate = auto; o[ i ].add( x ); o.push( x ); } );
				parentOf.push( i ); flagOf.push( false ); alive.push( true );
				if ( ! auto ) both( o => o[ o.length - 1 ].updateMatrix() );
				mark( i );

			} else if ( op < 0.7 ) { // remove a leaf

				if ( i > 0 && worlds[ 0 ].objects[ i ].children.length === 0 ) { const p = parentOf[ i ]; both( o => o[ p ].remove( o[ i ] ) ); alive[ i ] = false; mark( p ); }

			} else if ( op < 0.8 ) { // mark an object

				both( o => { o[ i ].matrixWorldNeedsUpdate = true; } );
				mark( i );

			} else if ( op < 0.88 ) { // switch the automatic update of an object; its matrix is updated when it is switched off

				const to = r() < 0.5;
				both( o => { o[ i ].matrixAutoUpdate = to; if ( ! to ) o[ i ].updateMatrix(); } );
				mark( i );

			}

		}

		const u = r(), j = r() * parentOf.length | 0;
		const full = ( what, f ) => { worlds.forEach( ( w, side ) => { if ( reference && side === 0 ) w.objects[ 0 ].updateMatrixWorld( true ); else f( w.objects ); } ); compare( what ); };
		if ( u < 0.4 ) full( 'updateMatrixWorld()', o => o[ 0 ].updateMatrixWorld() );
		else if ( u < 0.55 ) full( 'updateMatrixWorld( true )', o => o[ 0 ].updateMatrixWorld( true ) );
		else if ( u < 0.7 ) full( 'updateWorldMatrix( false, true )', o => o[ 0 ].updateWorldMatrix( false, true ) );
		else if ( u < 0.8 ) full( 'updateWorldMatrix( false, true, true )', o => o[ 0 ].updateWorldMatrix( false, true, true ) );
		else if ( alive[ j ] && partial ) {

			const up = r() < 0.5, down = r() < 0.5;
			const results = both( o => o[ j ].updateWorldMatrix( up, down ) );
			if ( ! flagged && results[ 0 ] !== results[ 1 ] ) { differences ++; if ( first === null ) first = { seed, what: 'return value of updateWorldMatrix()', j, up, down, results }; }
			// without the flag the whole graph has to agree at any time; with it only after a full update ( a partial update may leave a branch behind )
			if ( ! flagged ) compare( 'updateWorldMatrix( ' + up + ', ' + down + ' )' );

		}

	}

	both( o => o[ 0 ].updateMatrixWorld( true ) );
	compare( 'final updateMatrixWorld( true )' );
	return { compared, differences, first };

}

const seeds = Number( seedsArg );
const total = { runs: 0, compared: 0, differences: 0 };
for ( const [ flagged, partial, mode ] of [ [ false, true, 'default, flag never set' ], [ true, false, 'flagged, contract kept, no partial updates, against the baseline' ], [ true, true, 'flagged, contract kept, partial updates, against a forced update' ] ].filter( ( m, n ) => modesArg.includes( String( n + 1 ) ) ) ) {

	let c = 0, d = 0, first = null;
	for ( let seed = 1; seed <= seeds; seed ++ ) { const res = run( seed, flagged, partial ); c += res.compared; d += res.differences; if ( first === null ) first = res.first; total.runs ++; }
	console.log( JSON.stringify( { mode, seeds, compared: c, differences: d } ) );
	if ( first ) console.log( JSON.stringify( first ) );
	total.compared += c; total.differences += d;

}

console.log( JSON.stringify( total ) );
