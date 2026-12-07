import { defineMigration, type MigrationDefinition } from '@nocobase/db';

const migration: MigrationDefinition = defineMigration({
  name: '202612070099_test_demo_items',
  async up({ builder }) {
    await builder.createCollection('mcpDemoItems', (collection) => {
      collection.increments('id');
      collection.string('code', { length: 64, nullable: false, unique: true });
      collection.string('title', { length: 255, nullable: false });
      collection.string('secretNote', { length: 255, nullable: true });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('mcpDemoItems');
  },
});

export default migration;
