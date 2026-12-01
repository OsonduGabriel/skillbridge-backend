'use strict';

/**
 * Adds three opportunity types (apprenticeship, volunteer, project) and a
 * nullable "eligibility" column (fresh_graduate or nysc; null = the listing
 * does not say).
 *
 * The same change as plain SQL (Supabase SQL editor):
 *   docs/sql/20261130-add-opportunity-types-and-eligibility.sql
 *
 * Run this BEFORE deploying the code that uses the new values. Adding values
 * to a Postgres ENUM cannot be undone, so down() only removes the column.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    // Each ADD VALUE runs on its own (outside a transaction).
    for (const value of ['apprenticeship', 'volunteer', 'project']) {
      await queryInterface.sequelize.query(
        `ALTER TYPE "enum_opportunities_type" ADD VALUE IF NOT EXISTS '${value}'`
      );
    }

    const table = await queryInterface.describeTable('opportunities');

    if (!table.eligibility) {
      await queryInterface.addColumn('opportunities', 'eligibility', {
        type: Sequelize.STRING(20),
        allowNull: true,
      });
    }
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable('opportunities');

    if (table.eligibility) {
      await queryInterface.removeColumn('opportunities', 'eligibility');
    }
  },
};
