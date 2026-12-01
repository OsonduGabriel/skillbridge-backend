'use strict';

/**
 * Adds a nullable "eligibility" column to opportunities (fresh_graduate or
 * nysc; null = the listing does not say). Run BEFORE deploying the code that
 * reads it.
 *
 * The "type" column needs no change: on the SkillBridge Supabase database it
 * is plain text with no enum or check constraint, so the new types
 * (apprenticeship, volunteer, project) save as they are. If a database does
 * have an enum for it, add the values by hand first.
 *
 * Same change as plain SQL: docs/sql/20261130-add-opportunity-types-and-eligibility.sql
 */
module.exports = {
  async up(queryInterface, Sequelize) {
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
