export const DEFAULT_COOKIE_KEYS = ['partner_data', 'partner_info'];

export const ATTENDEE_STORAGE_KEY = 'attendeaseMember';

export const EXCHANGE_SESSION_STORAGE_KEY =
  'adobeid_ims_profile/exchangeweb2/false/AdobeID,additional_info.ownerOrg,additional_info.projectedProductContext,additional_info.roles,adobeio.appregistry.read,adobeio_api,ee.GROUP_ADPEXG,gnav,isv-installation-service.read,isv-installation-service.write,openid,pps.read,read_organizations,service_principals.read,service_principals.write,unified_dev_portal';

export const DEVELOPER_SESSION_STORAGE_KEY =
  'adobeid_ims_profile/adp-dd-web/false/AdobeID,additional_info.projectedProductContext,additional_info.roles,adobeio.appregistry.read,adobeio_api,gnav,openid,read_organizations,read_pc.dma_bullseye,session,uds_read,uds_write';

export const IMS_PROFILE_SESSION_STORAGE_KEYS = [
  EXCHANGE_SESSION_STORAGE_KEY,
  DEVELOPER_SESSION_STORAGE_KEY,
];

export const EVENT_DATA_READY_EVENT = 'eventDataReady';

/**
 * Name of the XDM Variable in AEP Launch
 * Used by searchVariableSetter and spaPageViewTitleTracker to read/write XDM data
 * @constant
 */
export const XDM_VARIABLE_NAME = 'XDMVariable';
