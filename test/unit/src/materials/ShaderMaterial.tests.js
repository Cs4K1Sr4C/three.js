import { ShaderMaterial } from '../../../../src/materials/ShaderMaterial.js';

import { Material } from '../../../../src/materials/Material.js';
import { getConsoleFunction, setConsoleFunction } from '../../../../src/utils.js';

export default QUnit.module( 'Materials', () => {

	QUnit.module( 'ShaderMaterial', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new ShaderMaterial();
			assert.strictEqual(
				object instanceof Material, true,
				'ShaderMaterial extends from Material'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new ShaderMaterial();
			assert.ok( object, 'Can instantiate a ShaderMaterial.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new ShaderMaterial();
			assert.ok(
				object.type === 'ShaderMaterial',
				'ShaderMaterial.type should be ShaderMaterial'
			);

		} );

		// PUBLIC
		QUnit.test( 'isShaderMaterial', ( assert ) => {

			const object = new ShaderMaterial();
			assert.ok(
				object.isShaderMaterial,
				'ShaderMaterial.isShaderMaterial should be true'
			);

		} );

		QUnit.test( 'index0AttributeName', ( assert ) => {

			const consoleFunction = getConsoleFunction();
			const logged = [];

			setConsoleFunction( ( type, message ) => logged.push( type + ' ' + message ) );

			try {

				const material = new ShaderMaterial();

				assert.strictEqual( material.index0AttributeName, undefined, 'The name is not set by default.' );

				const named = new ShaderMaterial( { index0AttributeName: 'position' } );

				assert.strictEqual( logged.length, 0, 'The name is accepted as a constructor parameter without a warning.' );
				assert.strictEqual( named.index0AttributeName, 'position', 'The constructor parameter is set.' );

				material.setValues( { index0AttributeName: 'normal' } );

				assert.strictEqual( logged.length, 0, 'The name is accepted by setValues() without a warning.' );
				assert.strictEqual( material.index0AttributeName, 'normal', 'setValues() sets the name.' );
				assert.strictEqual( named.clone().index0AttributeName, 'position', 'The name is copied by clone().' );

				material.setValues( { unknown: 1 } );

				assert.strictEqual( logged.length, 1, 'An unknown property still logs a warning.' );
				assert.ok( /'unknown' is not a property of THREE\.ShaderMaterial/.test( logged[ 0 ] ), 'The warning names the property and the material.' );

			} finally {

				setConsoleFunction( consoleFunction );

			}

		} );

	} );

} );
