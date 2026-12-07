'use client';
import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import Modal from '../ui/Modal.js';
import FormField from '../forms/FormField.js';
import CampaignCombobox from '../forms/CampaignCombobox.js';
import ConfirmDialog from '../ui/ConfirmDialog.js';
import { useToast } from '../ui/Toast.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { getApiError } from '../../lib/api.js';
import { getBulkConfig, bulkDeleteRecords, exportRecordsCsv, printMailingLabels, sendBulkEmail,
} from '../../lib/bulkModuleConfig.js';
import { getNoteMeta, notesApiSupported, resolveListNoteTarget } from '../../lib/noteHelpers.js';
import RecordNoteRowIcon from './RecordNoteRowIcon.js';
import RecordNotesSidePanel from './RecordNotesSidePanel.js';
import SortableEmailHeader from './SortableEmailHeader.js';
import ColumnResizer from './ColumnResizer.js';
import { useColumnWidths } from '../../hooks/useColumnWidths.js';
import * as tasksApi from '../../lib/services/tasks.js';
import * as campaignsApi from '../../lib/services/campaigns.js';
import * as leadsApi from '../../lib/services/leads.js';
import * as contactsApi from '../../lib/services/contacts.js';
import { fetchUsers, fetchMassUpdateFieldOptions, fetchLostReasons, isConvertMassUpdateField, filterLeadMassUpdateFields } from '../../lib/services/lookups.js';
import { fetchCampaignLookups, resolveOrCreateCampaignId, reassignRecordsToCampaign } from '../../lib/campaignRecordHelpers.js';
import { personRecordId, parsePersonRowId, campaignMembersFromSelection } from '../../lib/services/people.js';
import { buildSelectionLookup, isSelectionIdSelected, expandSelectionId } from '../../lib/selectionIdHelpers.js';
import EnrollMembersModal, { SEQUENCE_MEMBER_TYPES } from '../sequences/EnrollMembersModal.js';
import { isLostLeadStatus, isLeadStatusMassField } from '../../lib/statusHelpers.js';
import { logEmailSent, bulkSetLinkedInRequestSent } from '../../lib/outreachActivity.js';
import { useAuth } from '../../hooks/useAuth.js';
import { userDisplayName } from '../../lib/userHelpers.js';
import { missingRequiredMessage } from '../../lib/formValidation.js';
import { getConvertOptions, convertOptionsToLookup, filterConvertLookupOptions } from '../../lib/pipelineHelpers.js';
import { markRecordListStale } from '../../lib/recordUpdateEvents.js';

const defaultGetRowId = (r) => r.id;

const LEAD_MODULE_KEYS = new Set(['leads', 'raw-leads', 'qualified-leads', 'proposals']);

const CAMPAIGN_MEMBER_TYPES = {
  leads: 'lead',
  'raw-leads': 'lead',
  'qualified-leads': 'lead',
  proposals: 'lead',
  contacts: 'contact',
  accounts: 'account',
  companies: 'account',
};

const MODULE_PIPELINE_STAGE = {
  'raw-leads': 'raw_prospect',
  leads: 'contacted',
  'qualified-leads': 'qualified_lead',
  proposals: 'proposal',
};

function normalizeConvertTargetValue(value) {
  const target = String(value || '').trim().toLowerCase();
  if (!target) return '';
  if (target === 'raw_lead' || target === 'raw_prospect') return 'raw_prospect';
  if (target === 'lead' || target === 'contacted') return 'contacted';
  if (target === 'qualified' || target === 'qualified_lead') return 'qualified_lead';
  if (target === 'proposal') return 'proposal';
  return target;
}

function MassUpdatePanel({
  open, field, value, campaignName, onFieldChange, onValueChange, onCampaignChange, onCancel, onUpdate, updating,
  statusOptions, massUpdateFields, dynamicFields, loadingFields,
  valueOptions, loadingValueOptions, useDynamicFields, isConvertField,
  showLostReason, lostReason, lostReasonOptions, onLostReasonChange, loadingLostReasons,
  statusMassUpdateLabel = 'Status',
}) {
  if (!open) return null;

  const isDynamic = useDynamicFields && Array.isArray(dynamicFields) && dynamicFields.length > 0;
  const valuePlaceholder = isConvertField ? 'Select target' : 'Select value';
  const isCampaignField = String(field || '').toLowerCase() === 'campaign';
  const hasCampaignValue = !!(value || String(campaignName || '').trim());

  const staticFields = massUpdateFields || ['status', 'convert'];
  const isLinkedInField = field === 'linkedin_request_sent';

  let valueInput = null;
  if (field) {
    if (isCampaignField) {
      valueInput = (
        <div className="flex-1 min-w-0">
          <CampaignCombobox
            options={valueOptions || []}
            valueId={value || ''}
            valueLabel={campaignName || ''}
            onChange={({ campaign_id, campaign_name }) => onCampaignChange?.({ campaign_id, campaign_name })}
            disabled={loadingValueOptions}
            placeholder={loadingValueOptions ? 'Loading campaigns…' : 'Search or type campaign name'}
          />
        </div>
      );
    } else if (isLinkedInField) {
      valueInput = (
        <select className="input flex-1" value={value} onChange={(e) => onValueChange(e.target.value)}>
          <option value="">Select value</option>
          <option value="yes">Connection sent</option>
          <option value="no">Clear / not sent</option>
        </select>
      );
    } else if (loadingValueOptions) {
      valueInput = (
        <select className="input flex-1" disabled>
          <option>Loading options…</option>
        </select>
      );
    } else if (isConvertField) {
      valueInput = (
        <select className="input flex-1" value={value} onChange={(e) => onValueChange(e.target.value)}>
          <option value="">{valueOptions?.length ? 'Select target' : 'No options available'}</option>
          {(valueOptions || []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    } else if (useDynamicFields) {
      valueInput = (
        <select className="input flex-1" value={value} onChange={(e) => onValueChange(e.target.value)}>
          <option value="">{valueOptions?.length ? valuePlaceholder : 'No options available'}</option>
          {(valueOptions || []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    } else if (field === 'status' && statusOptions?.length) {
      valueInput = (
        <select className="input flex-1" value={value} onChange={(e) => onValueChange(e.target.value)}>
          <option value="">Select value</option>
          {statusOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    } else {
      valueInput = <input className="input flex-1" value={value} onChange={(e) => onValueChange(e.target.value)} placeholder="Enter value" />;
    }
  }

  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[450] w-full max-w-xl px-4">
      <div className="bg-white border border-zoho-border rounded-xl shadow-card-hover p-5 animate-scaleIn">
        <h3 className="text-sm font-semibold text-zoho-text mb-4">Mass Update</h3>
        <div className={`flex gap-2 items-stretch ${isCampaignField ? 'flex-col' : 'flex-wrap items-center'}`}>
          <select className={`input ${isCampaignField ? 'w-full' : 'w-52'}`} value={field} onChange={(e) => onFieldChange(e.target.value)} disabled={loadingFields}>
            <option value="">{loadingFields ? 'Loading fields…' : 'Select a field'}</option>
            {isDynamic
              ? dynamicFields.map(f => <option key={f.value} value={f.value}>{f.label}</option>)
              : <>
                  {staticFields.includes('status') && <option value="status">{statusMassUpdateLabel}</option>}
                  {staticFields.includes('convert') && <option value="convert">Convert</option>}
                  {staticFields.includes('campaign') && <option value="campaign">Campaign</option>}
                  {staticFields.includes('linkedin_request_sent') && <option value="linkedin_request_sent">LinkedIn Connection Sent</option>}
                </>
            }
          </select>
          {field && valueInput}
          {showLostReason && (
            loadingLostReasons ? (
              <select className="input flex-1" disabled><option>Loading reasons…</option></select>
            ) : (
              <select className="input flex-1" value={lostReason} onChange={(e) => onLostReasonChange(e.target.value)}>
                <option value="">Select lost reason</option>
                {(lostReasonOptions || []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            )
          )}
        </div>
        <div className="flex gap-2 justify-end mt-4 pt-3 border-t border-gray-100">
          <button type="button" onClick={onCancel} className="btn-secondary text-xs">Cancel</button>
          <button type="button" onClick={onUpdate} disabled={updating || loadingValueOptions || loadingLostReasons || !field || (!isCampaignField && !value) || (isCampaignField && !hasCampaignValue) || (showLostReason && !lostReason)} className="btn-primary text-xs">
            {updating ? 'Updating...' : 'Update'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function RecordDataTable({
  moduleKey,
  records = [],
  loading = false,
  columns = [],
  onRefresh,
  statusOptions = [],
  pagination,
  emptyMessage = 'No records found',
  getRowId = defaultGetRowId,
  totalMatching,
  fetchAllMatchingIds,
  selectionResetKey,
  massUpdateFieldsLoader,
  convertTargetsLoader,
  massUpdateHandler,
  sort,
  onSortChange,
  groupRows,
}) {
  const { showToast } = useToast();
  const { user } = useAuth();
  const { canEdit, canDelete, canAssignLeads, canEditRecord, canDeleteRecord, can, isSuperAdmin, isSalesManager } = usePermissions();
  const canRef = useRef(can);
  canRef.current = can;
  const config = useMemo(() => getBulkConfig(moduleKey), [moduleKey]);
  const currentStageTarget = MODULE_PIPELINE_STAGE[moduleKey] || null;
  const noteMeta = useMemo(() => getNoteMeta(moduleKey), [moduleKey]);
  const showNotes = notesApiSupported(moduleKey);

  // Columns the user dragged wider or narrower, remembered per list page.
  const { widths: columnWidths, setColumnWidth, resetColumnWidth } = useColumnWidths(moduleKey ? `list:${moduleKey}` : '');
  const columnWidthStyle = (columnId) => {
    const width = columnWidths[columnId];
    return width ? { width, minWidth: width, maxWidth: width } : undefined;
  };

  const [selected, setSelected] = useState([]);
  const [allMatchingSelected, setAllMatchingSelected] = useState(false);
  const [selectingAllMatching, setSelectingAllMatching] = useState(false);
  const [panelRecord, setPanelRecord] = useState(null);
  const [massUpdateOpen, setMassUpdateOpen] = useState(false);
  const [massField, setMassField] = useState('');
  const [massValue, setMassValue] = useState('');
  const [massCampaignName, setMassCampaignName] = useState('');
  const [massUpdating, setMassUpdating] = useState(false);
  const [dynamicMassFields, setDynamicMassFields] = useState([]);
  const [dynamicConvertTargets, setDynamicConvertTargets] = useState([]);
  const [massValueOptions, setMassValueOptions] = useState([]);
  const [loadingMassFields, setLoadingMassFields] = useState(false);
  const [loadingMassValueOptions, setLoadingMassValueOptions] = useState(false);
  const [massLostReason, setMassLostReason] = useState('');
  const [lostReasonOptions, setLostReasonOptions] = useState([]);
  const [loadingLostReasons, setLoadingLostReasons] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [taskModal, setTaskModal] = useState(false);
  const [campaignModal, setCampaignModal] = useState(false);
  const [campaignLookups, setCampaignLookups] = useState([]);
  const [selectedCampaign, setSelectedCampaign] = useState({ campaign_id: '', campaign_name: '' });
  const [users, setUsers] = useState([]);
  const [taskForm, setTaskForm] = useState({ title: '', due_date: '', assigned_to: '', description: '' });
  const [savingTask, setSavingTask] = useState(false);
  const [savingCampaign, setSavingCampaign] = useState(false);
  const [sequenceModal, setSequenceModal] = useState(false);
  const menuRef = useRef(null);

  const canEnrollInSequence = can('sequences', 'enroll') && Boolean(SEQUENCE_MEMBER_TYPES[moduleKey]);

  const selectedLookup = useMemo(() => buildSelectionLookup(selected), [selected]);

  const selectedRecords = useMemo(
    () => records.filter((r) => isSelectionIdSelected(selectedLookup, getRowId(r))),
    [records, selectedLookup, getRowId],
  );

  // Select-all-matching may include off-page rows — allow Mass Update with module edit access.
  const canMassEditSelection = allMatchingSelected
    ? Boolean(canEdit)
    : (selectedRecords.length > 0 && selectedRecords.every((record) => canEditRecord(record)));
  const canMassDeleteSelection = allMatchingSelected
    ? Boolean(canDelete)
    : (selectedRecords.length > 0 && selectedRecords.every((record) => canDeleteRecord(record)));

  useEffect(() => {
    setSelected([]);
    setAllMatchingSelected(false);
  }, [selectionResetKey]);

  useEffect(() => {
    const onClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const toggleSelect = useCallback((id) => {
    setAllMatchingSelected(false);
    setSelected((s) => {
      const lookup = buildSelectionLookup(s);
      if (isSelectionIdSelected(lookup, id)) {
        const drop = new Set(expandSelectionId(id));
        return s.filter((x) => !expandSelectionId(x).some((v) => drop.has(v)));
      }
      return [...s, id];
    });
  }, []);

  const toggleSelectAll = useCallback(() => {
    const ids = records.map(getRowId);
    const lookup = buildSelectionLookup(selected);
    const allOnPageSelected = ids.length > 0 && ids.every((id) => isSelectionIdSelected(lookup, id));
    if (allOnPageSelected) {
      setSelected([]);
      setAllMatchingSelected(false);
      return;
    }
    setAllMatchingSelected(false);
    setSelected((s) => {
      const merged = new Set(s);
      ids.forEach((id) => merged.add(id));
      return [...merged];
    });
  }, [records, getRowId, selected]);

  const clearSelection = () => {
    setSelected([]);
    setAllMatchingSelected(false);
  };

  const handleSelectAllMatching = async () => {
    if (!fetchAllMatchingIds) return;
    // Instant UI: mark all-matching and check the current page while IDs load.
    const pageIds = records.map(getRowId);
    setAllMatchingSelected(true);
    setSelected((prev) => [...new Set([...prev, ...pageIds])]);
    setSelectingAllMatching(true);
    try {
      const ids = await fetchAllMatchingIds();
      setSelected(ids);
      setAllMatchingSelected(true);
      showToast(`Selected all ${ids.length} ${config.label.toLowerCase()}`, 'success');
    } catch (err) {
      setAllMatchingSelected(false);
      showToast(getApiError(err));
    } finally {
      setSelectingAllMatching(false);
    }
  };

  const allSelected = records.length > 0 && (
    allMatchingSelected
    || records.every((r) => isSelectionIdSelected(selectedLookup, getRowId(r)))
  );
  const resolvedTotalMatching = totalMatching ?? records.length;
  const showSelectAllMatchingBanner = Boolean(
    fetchAllMatchingIds
    && allSelected
    && !allMatchingSelected
    && resolvedTotalMatching > records.length,
  );

  useEffect(() => {
    if (!massUpdateOpen || !massUpdateFieldsLoader) return;
    setLoadingMassFields(true);
    setDynamicMassFields([]);
    massUpdateFieldsLoader()
      .then((fields) => {
        let filtered = LEAD_MODULE_KEYS.has(moduleKey)
          ? filterLeadMassUpdateFields(fields, { canChangeOwner: canAssignLeads, moduleKey })
          : fields;
        const hasCampaign = filtered.some((f) => String(f.value).toLowerCase() === 'campaign');
        if (!hasCampaign && (LEAD_MODULE_KEYS.has(moduleKey) || moduleKey === 'contacts')) {
          filtered = [...filtered, { value: 'campaign', label: 'Campaign' }];
        }
        setDynamicMassFields(filtered);
      })
      .catch(() => setDynamicMassFields([]))
      .finally(() => setLoadingMassFields(false));
  }, [massUpdateOpen, massUpdateFieldsLoader, moduleKey, canAssignLeads]);

  useEffect(() => {
    const fieldDef = dynamicMassFields.find((f) => f.value === massField);
    const isConvert = isConvertMassUpdateField(fieldDef)
      || String(massField).toLowerCase() === 'convert'
      || String(massField).toLowerCase() === 'pipeline_convert';

    const fallbackTargets = () => convertOptionsToLookup(
      getConvertOptions(currentStageTarget || MODULE_PIPELINE_STAGE[moduleKey], {
        isAdmin: isSuperAdmin || isSalesManager,
        can: canRef.current,
      }),
    );

    if (!massField || !isConvert) {
      setDynamicConvertTargets([]);
      return undefined;
    }

    if (!convertTargetsLoader) {
      setDynamicConvertTargets(fallbackTargets());
      setLoadingMassValueOptions(false);
      return undefined;
    }

    let cancelled = false;
    const fallback = fallbackTargets();
    setDynamicConvertTargets(fallback);
    setLoadingMassValueOptions(false);

    convertTargetsLoader({ moduleKey, pipelineStage: currentStageTarget })
      .then((options) => {
        if (cancelled) return;
        const permitted = filterConvertLookupOptions(options, canRef.current);
        setDynamicConvertTargets(permitted.length ? permitted : fallback);
      })
      .catch(() => { if (!cancelled) setDynamicConvertTargets(fallback); });

    return () => { cancelled = true; };
  }, [massField, dynamicMassFields, convertTargetsLoader, moduleKey, currentStageTarget, isSuperAdmin, isSalesManager]);

  useEffect(() => {
    if (!massField) {
      setMassValueOptions([]);
      if (!convertTargetsLoader) setLoadingMassValueOptions(false);
      return undefined;
    }

    const fieldDef = massUpdateFieldsLoader
      ? dynamicMassFields.find((f) => f.value === massField)
      : null;
    const isConvert = isConvertMassUpdateField(fieldDef) || String(massField).toLowerCase() === 'convert';

    if (isConvert) {
      return undefined;
    }

    if (String(massField).toLowerCase() === 'campaign') {
      let cancelled = false;
      setLoadingMassValueOptions(true);
      setMassValueOptions([]);
      fetchCampaignLookups()
        .then((options) => { if (!cancelled) setMassValueOptions(options); })
        .catch(() => { if (!cancelled) setMassValueOptions([]); })
        .finally(() => { if (!cancelled) setLoadingMassValueOptions(false); });
      return () => { cancelled = true; };
    }

    if (!massUpdateFieldsLoader || !fieldDef) {
      setMassValueOptions([]);
      setLoadingMassValueOptions(false);
      return undefined;
    }

    let cancelled = false;
    setLoadingMassValueOptions(true);
    setMassValueOptions([]);

    fetchMassUpdateFieldOptions(fieldDef)
      .then((options) => { if (!cancelled) setMassValueOptions(options); })
      .catch(() => { if (!cancelled) setMassValueOptions([]); })
      .finally(() => { if (!cancelled) setLoadingMassValueOptions(false); });

    return () => { cancelled = true; };
  }, [massField, dynamicMassFields, massUpdateFieldsLoader, convertTargetsLoader]);

  const selectedMassFieldDef = dynamicMassFields.find((f) => f.value === massField);
  const massFieldKey = String(massField || '').toLowerCase();
  const isConvertMassField = isConvertMassUpdateField(selectedMassFieldDef)
    || massFieldKey === 'convert'
    || massFieldKey === 'pipeline_convert';
  const filteredConvertTargets = useMemo(() => {
    if (!isConvertMassField || !currentStageTarget) return dynamicConvertTargets;
    return (dynamicConvertTargets || []).filter((option) => (
      normalizeConvertTargetValue(option?.value) !== currentStageTarget
    ));
  }, [dynamicConvertTargets, isConvertMassField, currentStageTarget]);
  const showLostReasonField = massUpdateFieldsLoader
    && isLeadStatusMassField(massField, selectedMassFieldDef)
    && isLostLeadStatus(massValue);
  const staticConvertTargets = useMemo(() => {
    if (!isConvertMassField || massUpdateFieldsLoader) return [];
    return config.convertOptions || [];
  }, [isConvertMassField, massUpdateFieldsLoader, config]);
  const convertTargets = isConvertMassField
    ? (filteredConvertTargets.length ? filteredConvertTargets : staticConvertTargets)
    : [];

  useEffect(() => {
    if (!isConvertMassField || !massValue) return;
    const selectedTargetStillAvailable = convertTargets.some((option) => option.value === massValue);
    if (!selectedTargetStillAvailable) setMassValue('');
  }, [isConvertMassField, massValue, convertTargets]);

  useEffect(() => {
    if (!showLostReasonField) {
      setLostReasonOptions([]);
      setMassLostReason('');
      setLoadingLostReasons(false);
      return undefined;
    }
    let cancelled = false;
    setLoadingLostReasons(true);
    fetchLostReasons()
      .then((options) => { if (!cancelled) setLostReasonOptions(options); })
      .catch(() => { if (!cancelled) setLostReasonOptions([]); })
      .finally(() => { if (!cancelled) setLoadingLostReasons(false); });
    return () => { cancelled = true; };
  }, [showLostReasonField, massValue]);

  const hasConvertField = massUpdateFieldsLoader
    ? dynamicMassFields.some(isConvertMassUpdateField)
    : config.massUpdateFields?.includes('convert');

  const hasCampaignField = massUpdateFieldsLoader
    ? dynamicMassFields.some((f) => String(f.value).toLowerCase() === 'campaign')
    : config.massUpdateFields?.includes('campaign');

  const hasMassUpdate = massUpdateFieldsLoader
    || (config.massUpdateFields?.includes('status') && config.statusField)
    || config.massUpdateFields?.includes('convert')
    || config.massUpdateFields?.includes('campaign')
    || config.massUpdateFields?.includes('linkedin_request_sent')
    || hasConvertField
    || hasCampaignField;

  const handleSendEmail = () => {
    if (!config.emailField) {
      showToast('Email is not available for this module');
      return;
    }
    const url = sendBulkEmail(selectedRecords, config.emailField, {
      onSent: (record) => {
        const contactId = personRecordId(record) || record.id;
        if (contactId) {
          logEmailSent(String(contactId).split(':').pop(), {
            user: { id: user?.id, name: userDisplayName(user) },
          });
        }
      },
    });
    if (!url) {
      showToast('No email addresses found on selected records');
      return;
    }
    window.location.href = url;
    showToast('Opening email client…', 'success');
  };

  const handleMassUpdate = async () => {
    const isCampaignField = String(massField).toLowerCase() === 'campaign';
    const hasValue = isCampaignField
      ? !!(massValue || String(massCampaignName || '').trim())
      : !!massValue;
    if (!massField || !hasValue) return;
    setMassUpdating(true);
    const finishMassUpdate = () => {
      setMassUpdateOpen(false);
      setMassField('');
      setMassValue('');
      setMassCampaignName('');
      setMassLostReason('');
      clearSelection();
      onRefresh?.();
    };
    try {
      if (massField === 'linkedin_request_sent') {
        const sent = String(massValue).toLowerCase() === 'yes' || massValue === true || massValue === 'true';
        const contactIds = selected.map((rowId) => {
          const record = selectedRecords.find((r) => getRowId(r) === rowId);
          const parsed = parsePersonRowId(rowId);
          return personRecordId(record) || parsed.recordId || rowId;
        }).filter(Boolean);
        const { updated, sent_at } = bulkSetLinkedInRequestSent(contactIds, {
          sent,
          user: { id: user?.id, name: userDisplayName(user) },
        });
        // Best-effort persist when API supports the fields (ignored if unknown).
        if (sent && sent_at) {
          await Promise.allSettled(contactIds.map((id) => contactsApi.updateContact(id, {
            linkedin_request_sent: true,
            linkedin_request_sent_at: sent_at,
            linkedin_request_sent_by: user?.id || null,
          }).catch(() => null)));
        } else if (!sent) {
          await Promise.allSettled(contactIds.map((id) => contactsApi.updateContact(id, {
            linkedin_request_sent: false,
            linkedin_request_sent_at: null,
            linkedin_request_sent_by: null,
          }).catch(() => null)));
        }
        markRecordListStale();
        showToast(`LinkedIn connection ${sent ? 'marked sent' : 'cleared'} for ${updated} contact(s)`, 'success');
        finishMassUpdate();
        return;
      }

      if (isCampaignField) {
        const campaignId = await resolveOrCreateCampaignId({
          campaign_id: massValue,
          campaign_name: massCampaignName,
          campaigns: massValueOptions,
        });
        if (!campaignId) {
          showToast('Select or enter a campaign name');
          return;
        }
        const campaignLabel = String(massCampaignName || '').trim()
          || massValueOptions.find((o) => String(o.value) === String(campaignId))?.label
          || '';

        const memberType = CAMPAIGN_MEMBER_TYPES[moduleKey];
        if (!memberType) {
          showToast('Campaign assignment is not supported for this module');
          return;
        }

        // Use all selected ids — selectedRecords is only the current page.
        const members = moduleKey === 'contacts'
          ? campaignMembersFromSelection(selected, {
            records: selectedRecords,
            getRowId,
            defaultMemberType: 'contact',
          })
          : selected.map((id) => {
            const record = selectedRecords.find((r) => getRowId(r) === id);
            return {
              member_type: memberType,
              member_id: id,
              previous_campaign_id: record?.campaign_id || '',
            };
          }).filter((member) => member.member_id);

        if (!members.length) {
          showToast('No valid records selected');
          return;
        }
        await reassignRecordsToCampaign({
          campaignId,
          campaignName: campaignLabel,
          members,
        });
        markRecordListStale();
        showToast(`Updated campaign for ${members.length} record(s)`, 'success');
        finishMassUpdate();
        return;
      }

      if (massUpdateHandler) {
        const result = await massUpdateHandler(selected, massField, massValue, {
          lost_reason: showLostReasonField ? massLostReason : undefined,
          records: selectedRecords,
          statusOptions,
        });
        const failed = result?.failed_count ?? 0;
        const count = result?.success_count ?? result?.updated ?? selected.length;
        if (failed > 0 && count > 0) {
          showToast(`Updated ${count} record(s); ${failed} failed`);
          finishMassUpdate();
          return;
        }
        if (failed > 0) {
          showToast((result?.errors || []).join('; ') || `${failed} record(s) failed to update`);
          return;
        }
        showToast(result?.message || `Updated ${count} record(s)`, 'success');
      } else {
        const isStatusField = massField === 'status' || massField === 'lead_status';
        const results = await Promise.allSettled(selected.map(async (recordId) => {
          const record = selectedRecords.find((r) => getRowId(r) === recordId);
          const parsed = parsePersonRowId(recordId);
          const entity = (record?.entity_type || record?._entityType || parsed.entityType || '').toLowerCase();
          const targetId = moduleKey === 'contacts'
            ? (parsed.recordId || recordId)
            : recordId;

          if (isStatusField && config.statusField && config.update) {
            if (moduleKey === 'contacts') {
              const isLeadRow = ['lead', 'raw_lead', 'qualified_lead', 'proposal'].includes(entity)
                || entity.includes('lead');
              if (isLeadRow) {
                await leadsApi.updateLead(targetId, { [config.statusField]: massValue });
              } else {
                await contactsApi.updateContact(targetId, { [config.statusField]: massValue });
              }
            } else {
              await config.update(targetId, { [config.statusField]: massValue });
            }
            return true;
          }
          if (massField === 'convert' && config.convert) {
            await config.convert(targetId, massValue);
            return true;
          }
          throw new Error('Unsupported mass update');
        }));
        const success = results.filter((r) => r.status === 'fulfilled').length;
        const failed = results.length - success;
        if (!success) {
          showToast(failed > 1 ? `${failed} record(s) failed to update` : 'Update failed');
          return;
        }
        if (failed > 0) {
          showToast(`Updated ${success} record(s); ${failed} failed`);
        } else {
          showToast(`Updated ${success} record(s)`, 'success');
        }
      }
      finishMassUpdate();
    } catch (err) {
      const partial = err?.massUpdateResult;
      if (partial?.success_count > 0) {
        showToast(`Updated ${partial.success_count} record(s); ${partial.failed_count || 0} failed`);
        finishMassUpdate();
      } else {
        showToast(getApiError(err));
      }
    } finally {
      setMassUpdating(false);
    }
  };

  const handleDelete = async () => {
    try {
      const result = await bulkDeleteRecords(selected, config);
      showToast(`Deleted ${result.success_count ?? selected.length} record(s)`, 'success');
      setDeleteConfirm(false);
      clearSelection();
      onRefresh?.();
    } catch (err) {
      showToast(getApiError(err));
    }
  };

  const handleExport = () => {
    exportRecordsCsv(selectedRecords, config, `${moduleKey}-export.csv`);
    showToast(`Exported ${selectedRecords.length} record(s)`, 'success');
  };

  const handlePrintLabels = () => {
    printMailingLabels(selectedRecords, config);
  };

  const openTaskModal = () => {
    fetchUsers().then(setUsers).catch(() => {});
    setTaskForm({
      title: `Follow up: ${selectedRecords.length} record(s)`,
      due_date: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
      assigned_to: '',
      description: selectedRecords.map((r) => config.exportRow(r)).map((row) => Object.values(row).join(' — ')).join('\n'),
    });
    setTaskModal(true);
    setMenuOpen(false);
  };

  const saveTask = async () => {
    const missing = missingRequiredMessage([
      { label: 'task title', value: taskForm.title },
      { label: 'due date', value: taskForm.due_date },
      { label: 'assignee', value: taskForm.assigned_to },
    ]);
    if (missing) {
      showToast(missing);
      return;
    }
    setSavingTask(true);
    try {
      await tasksApi.createTask({ ...taskForm, status: 'not_started', priority: 'normal' });
      showToast('Task created', 'success');
      setTaskModal(false);
      clearSelection();
    } catch (err) {
      showToast(getApiError(err));
    } finally {
      setSavingTask(false);
    }
  };

  const openCampaignModal = () => {
    fetchCampaignLookups().then(setCampaignLookups).catch(() => setCampaignLookups([]));
    setSelectedCampaign({ campaign_id: '', campaign_name: '' });
    setCampaignModal(true);
    setMenuOpen(false);
  };

  const openSequenceModal = () => {
    setSequenceModal(true);
    setMenuOpen(false);
  };

  const sequenceMembers = useMemo(() => {
    const memberType = SEQUENCE_MEMBER_TYPES[moduleKey];
    if (!memberType) return [];
    if (moduleKey === 'contacts') {
      return campaignMembersFromSelection(selected, {
        records: selectedRecords,
        getRowId,
        defaultMemberType: 'contact',
      }).map(({ member_type, member_id }) => ({ member_type, member_id }));
    }
    return selected.map((memberId) => ({ member_type: memberType, member_id: memberId }));
  }, [moduleKey, selected, selectedRecords, getRowId]);

  const addToCampaign = async () => {
    const hasCampaign = !!(selectedCampaign.campaign_id || String(selectedCampaign.campaign_name || '').trim());
    if (!hasCampaign) return;
    setSavingCampaign(true);
    try {
      const campaignId = await resolveOrCreateCampaignId({
        ...selectedCampaign,
        campaigns: campaignLookups,
      });
      if (!campaignId) {
        showToast('Select or enter a campaign name');
        return;
      }

      const memberType = CAMPAIGN_MEMBER_TYPES[moduleKey];
      if (!memberType) {
        showToast('Add to Campaign is only supported for Leads and Contacts lists');
        return;
      }

      const members = moduleKey === 'contacts'
        ? campaignMembersFromSelection(selected, {
          records: selectedRecords,
          getRowId,
          defaultMemberType: 'contact',
        })
        : selected.map((id) => ({ member_type: memberType, member_id: id }));

      if (!members.length) {
        showToast('No valid records selected');
        return;
      }

      await campaignsApi.addCampaignMembers(
        campaignId,
        members.map(({ member_type, member_id }) => ({ member_type, member_id })),
      );

      showToast(`Added ${members.length} record(s) to campaign`, 'success');
      setCampaignModal(false);
      setSelectedCampaign({ campaign_id: '', campaign_name: '' });
      clearSelection();
    } catch (err) {
      showToast(getApiError(err));
    } finally {
      setSavingCampaign(false);
    }
  };

  const colSpan = columns.length + 1;

  return (
    <>
      <MassUpdatePanel
        open={massUpdateOpen}
        field={massField}
        value={massValue}
        campaignName={massCampaignName}
        onFieldChange={(f) => { setMassField(f); setMassValue(''); setMassCampaignName(''); setMassLostReason(''); }}
        onValueChange={(v) => { setMassValue(v); setMassLostReason(''); }}
        onCampaignChange={({ campaign_id, campaign_name }) => {
          setMassValue(campaign_id);
          setMassCampaignName(campaign_name);
          setMassLostReason('');
        }}
        onCancel={() => { setMassUpdateOpen(false); setMassField(''); setMassValue(''); setMassCampaignName(''); setMassLostReason(''); }}
        onUpdate={handleMassUpdate}
        updating={massUpdating}
        statusOptions={statusOptions}
        massUpdateFields={config.massUpdateFields}
        statusMassUpdateLabel={config.statusMassUpdateLabel}
        dynamicFields={dynamicMassFields}
        loadingFields={loadingMassFields}
        valueOptions={isConvertMassField ? convertTargets : massValueOptions}
        loadingValueOptions={loadingMassValueOptions}
        useDynamicFields={!!massUpdateFieldsLoader}
        isConvertField={isConvertMassField}
        showLostReason={showLostReasonField}
        lostReason={massLostReason}
        lostReasonOptions={lostReasonOptions}
        onLostReasonChange={setMassLostReason}
        loadingLostReasons={loadingLostReasons}
      />

      <div className="record-data-table-shell">
        {selected.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 shrink-0 bg-brand-50/80 border-b border-brand-200 text-sm">
            <span className="font-medium text-brand-800">
              {allMatchingSelected && resolvedTotalMatching > records.length
                ? (selectingAllMatching
                  ? `Selecting all ${resolvedTotalMatching} ${config.label.toLowerCase()}…`
                  : `All ${resolvedTotalMatching} ${config.label} selected.`)
                : `${selected.length} ${config.label} Selected.`}
            </span>
            <button type="button" onClick={clearSelection} className="text-brand-600 hover:underline text-xs font-medium">Clear</button>
            <div className="flex items-center gap-2 ml-auto flex-wrap">
              {config.emailField && (
                <button type="button" onClick={handleSendEmail} className="btn-secondary text-xs">Send Email</button>
              )}
              {canMassEditSelection && hasMassUpdate && (
                <button type="button" onClick={() => setMassUpdateOpen(true)} className="btn-secondary text-xs">Mass Update</button>
              )}
              <div className="relative" ref={menuRef}>
                <button type="button" onClick={() => setMenuOpen(!menuOpen)} aria-label="More actions"
                  className="w-8 h-8 rounded-lg border border-zoho-border bg-white flex items-center justify-center text-zoho-muted hover:bg-brand-50 hover:text-brand-600">
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>
                </button>
                {menuOpen && (
                  <div className="absolute right-0 top-full mt-1 bg-white border border-zoho-border rounded-xl shadow-card-hover py-1 w-52 z-40">
                    {canEdit && <button type="button" onClick={openTaskModal} className="w-full text-left px-3 py-2 text-sm hover:bg-brand-50">Create Task</button>}
                    {canEdit && <button type="button" onClick={openCampaignModal} className="w-full text-left px-3 py-2 text-sm hover:bg-brand-50">Add to Campaigns</button>}
                    {canEnrollInSequence && <button type="button" onClick={openSequenceModal} className="w-full text-left px-3 py-2 text-sm hover:bg-brand-50">Add to Sequence</button>}
                    <button type="button" onClick={() => { handlePrintLabels(); setMenuOpen(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-brand-50">Print Mailing Labels</button>
                    {canDelete && <button type="button" onClick={() => { if (!canMassDeleteSelection) { showToast('You can only delete records you own.'); setMenuOpen(false); return; } setDeleteConfirm(true); setMenuOpen(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-red-50 text-red-600">Delete</button>}
                    <button type="button" onClick={() => { handleExport(); setMenuOpen(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-brand-50">Export Selected Records</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {showSelectAllMatchingBanner && (
          <div className="flex flex-wrap items-center justify-center gap-1 px-4 py-2 shrink-0 bg-amber-50 border-b border-amber-200 text-sm text-amber-900">
            <span>All {records.length} on this page are selected.</span>
            <button
              type="button"
              onClick={handleSelectAllMatching}
              disabled={selectingAllMatching}
              className="font-semibold text-brand-600 hover:underline disabled:opacity-60"
            >
              {selectingAllMatching ? 'Selecting…' : `Select all ${resolvedTotalMatching} ${config.label.toLowerCase()}`}
            </button>
          </div>
        )}

        <div className="record-data-table-scroll">
          <table className="record-data-table w-full">
            <thead>
              <tr>
                <th className={`table-th ${showNotes ? 'w-[4.5rem]' : 'w-10'}`}>
                  <div className="flex items-center gap-2">
                    {showNotes && <span className="w-7 shrink-0" aria-hidden="true" />}
                    <input type="checkbox" className="rounded border-zoho-border" checked={allSelected} onChange={toggleSelectAll} aria-label="Select all" />
                  </div>
                </th>
                {columns.map((col) => (
                  <th
                    key={col.id}
                    className={`table-th relative ${columnWidths[col.id] ? 'is-sized' : ''} ${col.className || ''}`}
                    style={columnWidthStyle(col.id)}
                  >
                    {col.sortField === 'email' && onSortChange ? (
                      <SortableEmailHeader label={col.header} sort={sort} onSortChange={onSortChange} />
                    ) : col.header}
                    <ColumnResizer
                      label={typeof col.header === 'string' ? col.header : col.id}
                      onResize={(width, options) => setColumnWidth(col.id, width, options)}
                      onReset={() => resetColumnWidth(col.id)}
                    />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={colSpan} className="table-td text-center py-12 text-zoho-muted">Loading…</td></tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={colSpan} className="table-td text-center py-12 text-zoho-muted">{emptyMessage}</td></tr>
              ) : (groupRows ? groupRows(records) : [{ key: '', records }]).flatMap((group) => [
                ...(group.header ? [(
                  <tr key={`group-${group.key}`} className="list-table-group-row">
                    <td colSpan={colSpan} className="table-td">{group.header}</td>
                  </tr>
                )] : []),
                ...group.records.map((record) => {
                const id = getRowId(record);
                const recordLabel = noteMeta.getLabel(record);
                const noteTarget = resolveListNoteTarget({
                  moduleKey,
                  record,
                  rowId: id,
                  noteMeta,
                  parseRowId: parsePersonRowId,
                  getRecordId: personRecordId,
                });
                return (
                  <tr key={record._rowKey || id} className="list-table-row">
                    <td className="table-td">
                      <div className="flex items-center gap-2">
                        {showNotes && (
                          <RecordNoteRowIcon
                            relatedType={noteTarget.relatedType}
                            recordId={noteTarget.recordId}
                            moduleLabel={noteMeta.moduleLabel}
                            recordLabel={recordLabel}
                            onOpen={() => {
                              setPanelRecord({
                                id: noteTarget.recordId,
                                label: recordLabel,
                                relatedType: noteTarget.relatedType,
                              });
                            }}
                          />
                        )}
                        <input type="checkbox" className="rounded border-zoho-border" checked={allMatchingSelected || isSelectionIdSelected(selectedLookup, id)} onChange={() => toggleSelect(id)} />
                      </div>
                    </td>
                    {columns.map((col) => (
                      <td
                        key={col.id}
                        className={`table-td ${columnWidths[col.id] ? 'is-sized' : ''} ${col.className || ''}`}
                        style={columnWidthStyle(col.id)}
                      >
                        {col.cell(record)}
                      </td>
                    ))}
                  </tr>
                );
                }),
              ])}
            </tbody>
          </table>
        </div>

        {pagination && (
          <div className="record-data-table-footer">
            <p className="text-xs text-zoho-muted">{pagination.label || ''}</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => pagination.onPageChange(pagination.page - 1)} disabled={pagination.page <= 1} className="btn-secondary-sm disabled:opacity-40">← Prev</button>
              <span className="btn-secondary-sm pointer-events-none">{pagination.page} / {pagination.totalPages}</span>
              <button type="button" onClick={() => pagination.onPageChange(pagination.page + 1)} disabled={pagination.page >= pagination.totalPages} className="btn-secondary-sm disabled:opacity-40">Next →</button>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog open={deleteConfirm} message={`Delete ${selected.length} selected record(s)?`} confirmLabel="Delete" danger onConfirm={handleDelete} onCancel={() => setDeleteConfirm(false)} />

      {taskModal && (
        <Modal title="Create Task" onClose={() => setTaskModal(false)}>
          <div className="space-y-3">
            <FormField label="Task Title" required>
              <input className="input" value={taskForm.title} onChange={(e) => setTaskForm((f) => ({ ...f, title: e.target.value }))} />
            </FormField>
            <FormField label="Due Date" required>
              <input className="input" type="datetime-local" value={taskForm.due_date} onChange={(e) => setTaskForm((f) => ({ ...f, due_date: e.target.value }))} />
            </FormField>
            <FormField label="Assigned To" required>
              <select className="input" value={taskForm.assigned_to} onChange={(e) => setTaskForm((f) => ({ ...f, assigned_to: e.target.value }))}>
                <option value="">Select user</option>
                {users.map((u) => <option key={u.id || u.value} value={u.id || u.value}>{u.name}</option>)}
              </select>
            </FormField>
            <FormField label="Description">
              <textarea className="input min-h-[80px]" value={taskForm.description} onChange={(e) => setTaskForm((f) => ({ ...f, description: e.target.value }))} />
            </FormField>
          </div>
          <div className="flex gap-2 justify-end pt-4">
            <button onClick={() => setTaskModal(false)} className="btn-secondary">Cancel</button>
            <button onClick={saveTask} disabled={savingTask} className="btn-primary">{savingTask ? 'Saving...' : 'Create Task'}</button>
          </div>
        </Modal>
      )}

      {campaignModal && (
        <Modal title="Add to Campaign" onClose={() => setCampaignModal(false)}>
          <FormField label="Campaign">
            <CampaignCombobox
              options={campaignLookups}
              valueId={selectedCampaign.campaign_id}
              valueLabel={selectedCampaign.campaign_name}
              onChange={setSelectedCampaign}
              placeholder="Search or type campaign name"
            />
          </FormField>
          <div className="flex gap-2 justify-end pt-4">
            <button onClick={() => setCampaignModal(false)} className="btn-secondary">Cancel</button>
            <button
              onClick={addToCampaign}
              disabled={!(selectedCampaign.campaign_id || selectedCampaign.campaign_name?.trim()) || savingCampaign}
              className="btn-primary"
            >
              {savingCampaign ? 'Adding...' : 'Add to Campaign'}
            </button>
          </div>
        </Modal>
      )}

      <EnrollMembersModal
        open={sequenceModal}
        onClose={() => setSequenceModal(false)}
        members={sequenceMembers}
        memberType={SEQUENCE_MEMBER_TYPES[moduleKey]}
        onEnrolled={() => {
          setSequenceModal(false);
          clearSelection();
        }}
      />

      <RecordNotesSidePanel
        open={!!panelRecord && showNotes}
        onClose={() => setPanelRecord(null)}
        relatedType={panelRecord?.relatedType || noteMeta.relatedType}
        recordId={panelRecord?.id}
        recordLabel={panelRecord?.label}
        moduleLabel={noteMeta.moduleLabel}
        canEdit={canEdit}
      />
    </>
  );
}
