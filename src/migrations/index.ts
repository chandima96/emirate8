import * as promotions from './20261209_000000_promotions';
import * as promotionEmailDesign from './20261211_000000_promotion_email_design';
import * as seoContentExtras from './20261217_000000_seo_content_extras';
import * as searchTerms from './20261217_000001_search_terms';
import * as enableRls from './20261217_000002_enable_rls';
import * as authAttempts from './20261227_000000_auth_attempts';
import * as savedSearches from './20261228_000000_saved_searches';
import * as offplanVerification from './20261228_000001_offplan_verification';
import * as enquiryViewing from './20261228_000002_enquiry_viewing';
import * as brokerAgencyMemberships from './20261130_000001_broker_agency_memberships';
import * as feedRequestWindows from './20261130_000000_feed_request_windows';
import * as aiCredits from './20261118_000000_ai_credits';
import * as enquiryAgency from './20261118_000001_enquiry_agency';
import * as seoContent from './20261119_000000_seo_content';
import * as apiFeeds from './20261126_000000_api_feeds';
import * as enquiryFeed from './20261127_000000_enquiry_feed';
import * as teamBrokerOwnListings from './20261127_000001_team_broker_own_listings';
import * as propertyBrokers from './20261126_000001_property_brokers';
import * as membershipBilling from './20261111_000001_membership_billing';
import * as membershipPricing from './20261111_000000_membership_pricing';
import * as migration_20261026_000002_listing_fields from './20261026_000002_listing_fields';
import * as migration_20261027_135539_upgrade_payload_3_90_security_fields from './20261027_135539_upgrade_payload_3_90_security_fields';
import * as migration_20261110_000000_repair_missing_session_tables from './20261110_000000_repair_missing_session_tables';
import * as migration_20261020_012245_init from './20261020_012245_init';
import * as migration_20261020_024011 from './20261020_024011';
import * as migration_20261020_025344 from './20261020_025344';
import * as migration_20261020_031317 from './20261020_031317';
import * as migration_20261021_000000_control_room from './20261021_000000_control_room';
import * as migration_20261021_120000_control_staff_roles from './20261021_120000_control_staff_roles';
import * as migration_20261021_130000_property_permit_document from './20261021_130000_property_permit_document';
import * as migration_20261022_000000_developer_agency_platform from './20261022_000000_developer_agency_platform';
import * as migration_20261022_000001_migrate_owners_to_developers from './20261022_000001_migrate_owners_to_developers';
import * as migration_20261026_000000_agency_member_password from './20261026_000000_agency_member_password';
import * as migration_20261026_000001_account_suspension from './20261026_000001_account_suspension';
export const migrations = [
  // Applied after the existing schema migrations below.
  // Applied after the existing schema migrations below.
  {
    up: migration_20261020_012245_init.up,
    down: migration_20261020_012245_init.down,
    name: '20261020_012245_init',
  },
  {
    up: migration_20261020_024011.up,
    down: migration_20261020_024011.down,
    name: '20261020_024011',
  },
  {
    up: migration_20261020_025344.up,
    down: migration_20261020_025344.down,
    name: '20261020_025344',
  },
  {
    up: migration_20261020_031317.up,
    down: migration_20261020_031317.down,
    name: '20261020_031317'
  },
  {
    up: migration_20261021_000000_control_room.up,
    down: migration_20261021_000000_control_room.down,
    name: '20261021_000000_control_room'
  },
  {
    up: migration_20261021_120000_control_staff_roles.up,
    down: migration_20261021_120000_control_staff_roles.down,
    name: '20261021_120000_control_staff_roles'
  },
  {
    up: migration_20261021_130000_property_permit_document.up,
    down: migration_20261021_130000_property_permit_document.down,
    name: '20261021_130000_property_permit_document'
  },
  {
    up: migration_20261022_000000_developer_agency_platform.up,
    down: migration_20261022_000000_developer_agency_platform.down,
    name: '20261022_000000_developer_agency_platform'
  },
  {
    up: migration_20261022_000001_migrate_owners_to_developers.up,
    down: migration_20261022_000001_migrate_owners_to_developers.down,
    name: '20261022_000001_migrate_owners_to_developers'
  },
  {
    up: migration_20261026_000000_agency_member_password.up,
    down: migration_20261026_000000_agency_member_password.down,
    name: '20261026_000000_agency_member_password'
  },
  {
    up: migration_20261026_000001_account_suspension.up,
    down: migration_20261026_000001_account_suspension.down,
    name: '20261026_000001_account_suspension'
  },
  { up: migration_20261026_000002_listing_fields.up, down: migration_20261026_000002_listing_fields.down, name: '20261026_000002_listing_fields' },
  {
    up: migration_20261027_135539_upgrade_payload_3_90_security_fields.up,
    down: migration_20261027_135539_upgrade_payload_3_90_security_fields.down,
    name: '20261027_135539_upgrade_payload_3_90_security_fields'
  },
  {
    up: migration_20261110_000000_repair_missing_session_tables.up,
    down: migration_20261110_000000_repair_missing_session_tables.down,
    name: '20261110_000000_repair_missing_session_tables'
  },
  { up: membershipPricing.up, down: membershipPricing.down, name: '20261111_000000_membership_pricing' },
  { up: membershipBilling.up, down: membershipBilling.down, name: '20261111_000001_membership_billing' },
  { up: aiCredits.up, down: aiCredits.down, name: '20261118_000000_ai_credits' },
  { up: enquiryAgency.up, down: enquiryAgency.down, name: '20261118_000001_enquiry_agency' },
  { up: seoContent.up, down: seoContent.down, name: '20261119_000000_seo_content' },
  { up: apiFeeds.up, down: apiFeeds.down, name: '20261126_000000_api_feeds' },
  { up: propertyBrokers.up, down: propertyBrokers.down, name: '20261126_000001_property_brokers' },
  { up: enquiryFeed.up, down: enquiryFeed.down, name: '20261127_000000_enquiry_feed' },
  { up: teamBrokerOwnListings.up, down: teamBrokerOwnListings.down, name: '20261127_000001_team_broker_own_listings' },
  { up: feedRequestWindows.up, down: feedRequestWindows.down, name: '20261130_000000_feed_request_windows' },
  { up: brokerAgencyMemberships.up, down: brokerAgencyMemberships.down, name: '20261130_000001_broker_agency_memberships' },
  { up: promotions.up, down: promotions.down, name: '20261209_000000_promotions' },
  { up: promotionEmailDesign.up, down: promotionEmailDesign.down, name: '20261211_000000_promotion_email_design' },
  { up: seoContentExtras.up, down: seoContentExtras.down, name: '20261217_000000_seo_content_extras' },
  { up: searchTerms.up, down: searchTerms.down, name: '20261217_000001_search_terms' },
  { up: enableRls.up, down: enableRls.down, name: '20261217_000002_enable_rls' },
  { up: authAttempts.up, down: authAttempts.down, name: '20261227_000000_auth_attempts' },
  { up: savedSearches.up, down: savedSearches.down, name: '20261228_000000_saved_searches' },
  { up: offplanVerification.up, down: offplanVerification.down, name: '20261228_000001_offplan_verification' },
  { up: enquiryViewing.up, down: enquiryViewing.down, name: '20261228_000002_enquiry_viewing' },
];
