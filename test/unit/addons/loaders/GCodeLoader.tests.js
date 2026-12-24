import { GCodeLoader } from '../../../../examples/jsm/loaders/GCodeLoader.js';

// The regular lines are read directly from the text, every other line (for instance with a no-break space as the
// separator) by the general parser. Both must give the same result.

function parse( text, splitLayer = false ) {

	const loader = new GCodeLoader();
	loader.splitLayer = splitLayer;

	return loader.parse( text );

}

// the segments of an object as numbers, rounded to float32 like the position attribute

function f32( ...values ) {

	return values.map( Math.fround );

}

function getValues( group ) {

	return group.children.map( ( child ) => ( {
		name: child.name,
		material: child.material.name,
		position: Array.from( child.geometry.getAttribute( 'position' ).array )
	} ) );

}

// the same values, -0 and NaN included

function sameValues( a, b ) {

	if ( a.length !== b.length ) return false;

	for ( let i = 0; i < a.length; i ++ ) {

		if ( a[ i ].name !== b[ i ].name || a[ i ].material !== b[ i ].material || a[ i ].position.length !== b[ i ].position.length ) return false;

		for ( let j = 0; j < a[ i ].position.length; j ++ ) {

			if ( Object.is( a[ i ].position[ j ], b[ i ].position[ j ] ) === false ) return false;

		}

	}

	return true;

}

function same( text, expected ) {

	return sameValues( getValues( parse( text ) ), expected ) && sameValues( getValues( parse( text.replace( / /g, '\u00a0' ) ) ), expected );

}

// a program with moves in all the forms of the arguments, as lines of text

function createProgramLines() {

	let seed = 5;
	const random = () => {

		seed = ( Math.imul( seed, 1664525 ) + 1013904223 ) >>> 0;
		return seed / 4294967296;

	};

	const lines = [ ';FLAVOR:Marlin', 'G21', 'G90', 'M82', 'G92 E0', 'G1 Z15.0 F9000', 'G28 X0 Y0 ;move X/Y to min endstops' ];
	let z = 0.3;

	for ( let i = 0; i < 120; i ++ ) {

		if ( i % 30 === 0 ) {

			z += 0.2;
			lines.push( `;LAYER:${ i / 30 }`, `G0 F3600 Z${ z.toFixed( 1 ) }` );

		}

		const x = ( random() * 100 ).toFixed( 3 );
		const y = ( random() * 100 - 50 ).toFixed( 3 );

		if ( i % 11 === 0 ) lines.push( `G0 X${ x } Y${ y }` );
		else if ( i % 7 === 0 ) lines.push( `G1 F1800 X${ x } Y${ y } E${ ( i * 0.04 ).toFixed( 5 ) }` );
		else if ( i % 13 === 0 ) lines.push( `g1 y${ y } z${ ( z + 0.1 ).toFixed( 2 ) }` );
		else if ( i % 17 === 0 ) lines.push( `G92 E${ ( i * 0.04 ).toFixed( 2 ) }`, 'M107', 'G4 P100' );
		else lines.push( `G1 X${ x } Y${ y } E${ ( i * 0.04 + 0.01 ).toFixed( 5 ) }` );

	}

	lines.push( 'G91', 'G1 X1 Y-1 E0.1', 'M83', 'G1 X-1 Y1 E0.1', 'G90', 'M84' );

	return lines;

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'GCodeLoader', () => {

			QUnit.test( 'parse() draws the moves that extrude and the moves that do not, and starts a layer at a new height', ( assert ) => {

				const text = [ 'G90', 'G0 X1 Y2 Z0.3', 'G1 X4 Y2 E1', 'G1 X4 Y6 E2', 'G1 Z0.5', 'G1 X0 Y0 E3' ].join( '\n' );

				const extruded = f32( 1, 2, 0.3, 4, 2, 0.3, 4, 2, 0.3, 4, 6, 0.3, 4, 6, 0.5, 0, 0, 0.5 );
				const path = f32( 0, 0, 0, 1, 2, 0.3, 4, 6, 0.3, 4, 6, 0.5 );

				const group = parse( text );

				assert.deepEqual( getValues( group ), [
					{ name: 'layer3', material: 'extruded', position: extruded },
					{ name: 'layer3', material: 'path', position: path }
				], 'one object for all layers' );

				// the layers are separate objects, the first one starts at the height of the first position

				assert.deepEqual( getValues( parse( text, true ) ), [
					{ name: 'layer0', material: 'extruded', position: [] },
					{ name: 'layer0', material: 'path', position: f32( 0, 0, 0, 1, 2, 0.3 ) },
					{ name: 'layer1', material: 'extruded', position: f32( 1, 2, 0.3, 4, 2, 0.3, 4, 2, 0.3, 4, 6, 0.3 ) },
					{ name: 'layer1', material: 'path', position: f32( 4, 6, 0.3, 4, 6, 0.5 ) },
					{ name: 'layer2', material: 'extruded', position: f32( 4, 6, 0.5, 0, 0, 0.5 ) },
					{ name: 'layer2', material: 'path', position: [] }
				], 'one object per layer' );

				assert.ok( same( text, getValues( group ) ), 'the general parser gives the same result' );

			} );

			QUnit.test( 'parse() reads relative positioning and the override of the extrusion by M82 and M83', ( assert ) => {

				const relative = [ 'G91', 'M83', 'G1 X1 Y1 E0.5', 'G1 X1 Y1 E0.5', 'G1 X-2 Y0 E-0.5' ].join( '\n' );

				assert.deepEqual( getValues( parse( relative ) ), [
					{ name: 'layer1', material: 'extruded', position: f32( 0, 0, 0, 1, 1, 0, 1, 1, 0, 2, 2, 0 ) },
					{ name: 'layer1', material: 'path', position: f32( 2, 2, 0, 0, 2, 0 ) }
				], 'relative positioning and relative extrusion' );

				// M82 puts the extrusion into absolute mode while the positions stay relative, G90 and G91 reset the override

				const absoluteExtrusion = [ 'G91', 'M82', 'G1 X1 E1', 'G1 X1 E2', 'G1 X1 E1' ].join( '\n' );

				assert.deepEqual( getValues( parse( absoluteExtrusion ) ), [
					{ name: 'layer1', material: 'extruded', position: f32( 0, 0, 0, 1, 0, 0, 1, 0, 0, 2, 0, 0 ) },
					{ name: 'layer1', material: 'path', position: f32( 2, 0, 0, 3, 0, 0 ) }
				], 'absolute extrusion' );

				const reset = [ 'G91', 'M83', 'G90', 'G1 X1 E1', 'G1 X2 E2' ].join( '\n' );

				assert.deepEqual( getValues( parse( reset ) ), [
					{ name: 'layer1', material: 'extruded', position: f32( 0, 0, 0, 1, 0, 0, 1, 0, 0, 2, 0, 0 ) },
					{ name: 'layer1', material: 'path', position: [] }
				], 'G90 ends the override' );

				for ( const text of [ relative, absoluteExtrusion, reset ] ) {

					assert.ok( same( text, getValues( parse( text ) ) ), 'the general parser gives the same result' );

				}

			} );

			QUnit.test( 'parse() sets the position with G92', ( assert ) => {

				// the second G92 sets X and Y only, the extrusion stays at 6 and the last move does not extrude

				const text = [ 'G92 X10 Y20 Z1 E5', 'G1 X11 Y20 Z1 E6', 'G92 X0 Y0', 'G1 X1 E6' ].join( '\n' );

				assert.deepEqual( getValues( parse( text ) ), [
					{ name: 'layer1', material: 'extruded', position: f32( 10, 20, 1, 11, 20, 1 ) },
					{ name: 'layer1', material: 'path', position: f32( 0, 0, 1, 1, 0, 1 ) }
				] );

				assert.ok( same( text, getValues( parse( text ) ) ), 'the general parser gives the same result' );

			} );

			QUnit.test( 'parse() reads numbers like parseFloat() does', ( assert ) => {

				const tokens = [
					'0', '-0', '0.0', '-0.0', '1', '-1', '0.1', '-0.1', '0.5', '123456789', '0.123456', '-0.000001', '123456.789012',
					'1e5', '1E-5', '2.5e+3', '.5', '-.5', '5.', '+1.5', '4.35', '1e22', '1e23', '0.30000000000000004', '123456789012345',
					'1234567890123456', '9007199254740993', '0.1234567890123456789', '1e400', '00012.5000', '1.5abc', '1;', '0x10', 'nan', 'abc', ''
				];

				for ( const token of tokens ) {

					const expected = Math.fround( parseFloat( token ) );

					for ( const text of [ `G1 X${ token } E1`, `G1 X${ token }`, `G1 E1 X${ token } ;c`, `G1\u00a0X${ token }` ] ) {

						const values = getValues( parse( text ) );
						const position = values.length > 0 ? values[ 0 ].position.concat( values[ 1 ].position ) : [];

						// X is the fourth value of the first segment of the extruded or the path object

						const x = position.length > 0 ? ( values[ 0 ].position.length > 0 ? values[ 0 ].position[ 3 ] : values[ 1 ].position[ 3 ] ) : undefined;

						assert.ok( Object.is( x, expected ), `${ text } moves to ${ parseFloat( token ) }` );

					}

				}

			} );

			QUnit.test( 'parse() gives the same result for every way of writing the white space and the comments of the lines', ( assert ) => {

				const lines = createProgramLines();
				const expected = getValues( parse( lines.join( '\n' ) ) );

				assert.ok( expected[ 0 ].position.length > 300, 'the program draws many segments' );
				assert.ok( expected[ 1 ].position.length > 30, 'the program has moves that do not extrude' );

				const variants = {
					'LF at the end': lines.join( '\n' ) + '\n',
					'CRLF': lines.join( '\r\n' ),
					'tabs': lines.map( ( line ) => line.replace( / /g, '\t' ) ).join( '\n' ),
					'wide': lines.map( ( line ) => line.replace( / /g, '   ' ) ).join( '\n' ),
					'trailing space': lines.map( ( line ) => line + ' \t' ).join( '\n' ),
					'leading space': lines.map( ( line ) => '  \t' + line ).join( '\n' ),
					'blank lines': lines.join( '\n\n   \n' ),
					'comments': lines.map( ( line, i ) => i % 2 === 0 ? line + ' ;a comment' : line + ';c' ).join( '\n' ),
					'comments and CRLF': lines.map( ( line, i ) => i % 2 === 0 ? line + ' ;a comment' : line ).join( '\r\n' ),
					'upper case': lines.map( ( line ) => line.startsWith( ';' ) ? line : line.toUpperCase() ).join( '\n' ),
					'no-break space': lines.map( ( line ) => line.replace( / /g, '\u00a0' ) ).join( '\n' ),
					'mixed': lines.map( ( line, i ) => i % 3 === 0 ? line.replace( / /g, '\u00a0' ) : ( i % 3 === 1 ? line + ' ' : line ) ).join( '\r\n' )
				};

				for ( const name in variants ) {

					assert.ok( sameValues( getValues( parse( variants[ name ] ) ), expected ), name );
					assert.ok( sameValues( getValues( parse( variants[ name ], true ) ), getValues( parse( lines.join( '\n' ), true ) ) ), `${ name }, one object per layer` );

				}

			} );

			QUnit.test( 'parse() reads a ; as a comment only if a character follows it, and the comment ends at a CR', ( assert ) => {

				// the positions of the objects with the moves that extrude and with the moves that do not

				const positions = ( text ) => getValues( parse( text ) ).map( ( object ) => object.position );

				// a ; at the end of the line is no comment: X5; is read as 5, and G1; is no command

				assert.deepEqual( positions( 'G1 X5;' ), [[], f32( 0, 0, 0, 5, 0, 0 ) ], 'the value of X5; is 5' );
				assert.deepEqual( positions( 'G1;' ), [[], []], 'G1; is no command' );

				// a comment removes the rest of the line

				assert.deepEqual( positions( 'G1 X5; E1' ), [[], f32( 0, 0, 0, 5, 0, 0 ) ], 'E1 is a comment' );
				assert.deepEqual( positions( 'G1; X5' ), [[], f32( 0, 0, 0, 0, 0, 0 ) ], 'G1; X5 is the command G1 without arguments' );
				assert.deepEqual( positions( 'G1 X7 ;G1 X8' ), [[], f32( 0, 0, 0, 7, 0, 0 ) ], 'commands in a comment are not read' );
				assert.deepEqual( positions( 'G1 X6 E1;c' ), [ f32( 0, 0, 0, 6, 0, 0 ), []], 'a comment behind a number' );

				// a CR ends the comment, the rest of the line is read again

				assert.deepEqual( positions( 'G1 X1 ;c\rE1' ), [ f32( 0, 0, 0, 1, 0, 0 ), []], 'a CR ends the comment' );
				assert.deepEqual( positions( ';c\rG1 X3 E1' ), [ f32( 0, 0, 0, 3, 0, 0 ), []], 'a CR ends a comment at the start of the line' );
				assert.deepEqual( positions( 'G1 X2 ;c\u2028E1' ), [ f32( 0, 0, 0, 2, 0, 0 ), []], 'a line separator ends the comment' );

				for ( const text of [ 'G1 X5;', 'G1;', 'G1 X5; E1', 'G1; X5', 'G1 X7 ;G1 X8', 'G1 X6 E1;c', 'G1 X1 ;c\rE1', ';c\rG1 X3 E1', 'G1 X2 ;c\u2028E1' ] ) {

					assert.ok( same( text, getValues( parse( text ) ) ), `${ JSON.stringify( text ) }: the general parser gives the same result` );

				}

			} );

			QUnit.test( 'parse() ignores the arguments and the commands that it does not use', ( assert ) => {

				const text = [
					'M104 S200', 'M117 Printing...', 'G28 X5 Y5', 'G2 X1 Y1 I1 J1', 'G3 X1 Y1 I1 J1', 'N10 G1 X9 E9', 'G01 X9 E9', 'G1X9E9', 'T0', '%', '(G1 X9 E9)',
					'G1 A9 B9 S9 X1 E1', 'G1 X2 I9 J9 P9 E2', 'G1 *9 X3 5 E3'
				].join( '\n' );

				assert.deepEqual( getValues( parse( text ) ), [
					{ name: 'layer1', material: 'extruded', position: f32( 0, 0, 0, 1, 0, 0, 1, 0, 0, 2, 0, 0, 2, 0, 0, 3, 0, 0 ) },
					{ name: 'layer1', material: 'path', position: [] }
				] );

				assert.ok( same( text, getValues( parse( text ) ) ), 'the general parser gives the same result' );

			} );

			QUnit.test( 'parse() reads a command as a whole', ( assert ) => {

				// G90.1, G90; and M82.1, M82; are not G90 and M82: the positioning stays relative and the extrusion relative

				const text = [ 'G91', 'G90.1', 'G90;', 'M83', 'M82.1', 'M82;', 'G1 X1 E1', 'G1 X1 E1' ].join( '\n' );

				const expected = [
					{ name: 'layer1', material: 'extruded', position: f32( 0, 0, 0, 1, 0, 0, 1, 0, 0, 2, 0, 0 ) },
					{ name: 'layer1', material: 'path', position: [] }
				];

				assert.deepEqual( getValues( parse( text ) ), expected );
				assert.ok( same( text, expected ), 'the general parser gives the same result' );

			} );

			QUnit.test( 'parse() does not carry the arguments of a line over to the next line', ( assert ) => {

				// the arguments of a command that does not use them, and of a move whose next line has none

				const text = [ 'G91', 'G28 X5 Y5', 'G1 E1', 'G1 X5 E2', 'G1 E3', 'G92 E0', 'G92 X1', 'G1 E1' ].join( '\n' );

				const expected = [
					{ name: 'layer1', material: 'extruded', position: f32( 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 0, 0, 5, 0, 0, 5, 0, 0, 1, 0, 0, 1, 0, 0 ) },
					{ name: 'layer1', material: 'path', position: [] }
				];

				assert.deepEqual( getValues( parse( text ) ), expected );
				assert.ok( same( text, expected ), 'the general parser gives the same result' );

				// the arguments of a line that the general parser reads (no-break spaces) do not reach the next regular line

				assert.deepEqual( getValues( parse( [ 'G91', 'G28\u00a0X5\u00a0Y5', 'G1 E1' ].join( '\n' ) ) ), [
					{ name: 'layer1', material: 'extruded', position: f32( 0, 0, 0, 0, 0, 0 ) },
					{ name: 'layer1', material: 'path', position: [] }
				], 'a regular line after a line of the general parser' );

			} );

			QUnit.test( 'parse() uses the last value of an argument that is given twice', ( assert ) => {

				assert.deepEqual( getValues( parse( 'G1 X1 X2 E1 E2 Z5 z6' ) )[ 0 ].position, f32( 0, 0, 0, 2, 0, 6 ) );
				assert.deepEqual( getValues( parse( 'G1 X1 X2 E1 E2 Z5 z6'.replace( / /g, '\u00a0' ) ) )[ 0 ].position, f32( 0, 0, 0, 2, 0, 6 ) );

			} );

			QUnit.test( 'parse() reads a missing value as NaN', ( assert ) => {

				const position = getValues( parse( 'G1 X E1' ) )[ 0 ].position;

				assert.deepEqual( position.map( String ), [ '0', '0', '0', 'NaN', '0', '0' ] );
				assert.deepEqual( getValues( parse( 'G1 X E1'.replace( / /g, '\u00a0' ) ) )[ 0 ].position.map( String ), [ '0', '0', '0', 'NaN', '0', '0' ] );

			} );

		} );

	} );

} );
