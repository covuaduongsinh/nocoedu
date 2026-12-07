import { defineMigration, type MigrationDefinition } from '@nocobase/db';

const migration: MigrationDefinition = defineMigration({
  name: '202612070001_mcp_server_settings',

  async up({ builder }) {
    await builder.createCollection('mcpServerSettings', (collection) => {
      collection.increments('id');
      collection.string('key', { length: 64, nullable: false, unique: true });
      collection.boolean('enabled', { nullable: false, defaultValue: true });
      collection.boolean('readOnly', { nullable: false, defaultValue: true });
      collection.boolean('allowCreate', {
        nullable: false,
        defaultValue: false,
      });
      collection.boolean('allowUpdate', {
        nullable: false,
        defaultValue: false,
      });
      collection.boolean('allowDelete', {
        nullable: false,
        defaultValue: false,
      });
      collection.boolean('allowApiCall', {
        nullable: false,
        defaultValue: true,
      });
      collection.integer('maxPageSize', { nullable: false, defaultValue: 50 });
      collection.json('allowedCollections', { nullable: true });
      collection.json('blockedCollections', { nullable: true });
      collection.json('apiAllowlist', { nullable: true });
      collection.json('apiDenylist', { nullable: true });
      collection.datetime('updatedAt', { nullable: true });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('mcpServerSettings');
  },
});

export default migration;
