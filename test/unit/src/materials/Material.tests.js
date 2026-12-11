import { Material } from '../../../../src/materials/Material.js';

import { EventDispatcher } from '../../../../src/core/EventDispatcher.js';
import { getConsoleFunction, setConsoleFunction } from '../../../../src/utils.js';

export default QUnit.module( 'Materials', () => {

	QUnit.module( 'Material', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new Material();
			assert.strictEqual(
				object instanceof EventDispatcher, true,
				'Material extends from EventDispatcher'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new Material();
			assert.ok( object, 'Can instantiate a Material.' );

		} );

		// PROPERTIES

		QUnit.test( 'type', ( assert ) => {

			const object = new Material();
			assert.ok(
				object.type === 'Material',
				'Material.type should be Material'
			);

		} );

		// PUBLIC
		QUnit.test( 'isMaterial', ( assert ) => {

			const object = new Material();
			assert.ok(
				object.isMaterial,
				'Material.isMaterial should be true'
			);

		} );

		QUnit.test( 'dispose', ( assert ) => {

			assert.expect( 0 );

			const object = new Material();
			object.dispose();

		} );

		QUnit.test( 'setValues', ( assert ) => {

			const consoleFunction = getConsoleFunction();
			const logged = [];

			setConsoleFunction( ( type, message ) => logged.push( type + ' ' + message ) );

			try {

				const material = new Material();

				material.setValues( { opacity: 0.5, name: 'material' } );

				assert.strictEqual( material.opacity, 0.5, 'Sets the value of an existing property.' );
				assert.strictEqual( material.name, 'material', 'Sets a second property.' );
				assert.strictEqual( logged.length, 0, 'Existing properties log nothing.' );

				material.setValues( { unknown: 1 } );

				assert.strictEqual( logged.length, 1, 'An unknown property logs one warning.' );
				assert.ok( /'unknown' is not a property of THREE\.Material/.test( logged[ 0 ] ), 'The warning names the property and the material.' );
				assert.strictEqual( material.unknown, undefined, 'An unknown property is not set.' );

				material.setValues( { opacity: undefined } );

				assert.strictEqual( logged.length, 2, 'An undefined value logs one warning.' );
				assert.ok( /parameter 'opacity' has value of undefined/.test( logged[ 1 ] ), 'The warning names the parameter.' );
				assert.strictEqual( material.opacity, 0.5, 'An undefined value does not change the property.' );

			} finally {

				setConsoleFunction( consoleFunction );

			}

		} );

	} );

} );
