'use strict';

const stringify = require('json-stringify-deterministic');
const sortKeysRecursive = require('sort-keys-recursive');
const { Contract } = require('fabric-contract-api');

class ConsentContract extends Contract {

    async RegisterDataset(ctx, datasetId, manifestHash) {
        this._onlyHospital(ctx);
        const key = `DATASET_${datasetId}`;
        if (await this._exists(ctx, key)) {
            throw new Error(`Dataset ${datasetId} already exists`);
        }
        return this._put(ctx, key, { datasetId, manifestHash });
    }

    async GrantConsent(ctx, consentId, patientPseudonym, datasetId, purpose, expiry) {
        this._onlyHospital(ctx);
        const key = `CONSENT_${consentId}`;
        if (await this._exists(ctx, key)) {
            throw new Error(`Consent ${consentId} already exists`);
        }
        if (!await this._exists(ctx, `DATASET_${datasetId}`)) {
            throw new Error(`Dataset ${datasetId} does not exist`);
        }
        const end = Date.parse(expiry);
        if (Number.isNaN(end) || end <= this._now(ctx)) {
            throw new Error('expiry must be a future date such as 2027-12-31T00:00:00Z');
        }
        return this._put(ctx, key, {
            consentId, patientPseudonym, datasetId, purpose, expiry, status: 'GRANTED'
        });
    }

    async ReadConsent(ctx, consentId) {
        return JSON.stringify(await this._get(ctx, `CONSENT_${consentId}`));
    }

    async WithdrawConsent(ctx, consentId) {
        this._onlyHospital(ctx);
        return this._close(ctx, consentId, 'WITHDRAWN');
    }

    async ExpireConsent(ctx, consentId) {
        this._onlyHospital(ctx);
        const consent = await this._get(ctx, `CONSENT_${consentId}`);
        if (this._now(ctx) < Date.parse(consent.expiry)) {
            throw new Error(`Consent ${consentId} has not reached its expiry date`);
        }
        return this._close(ctx, consentId, 'EXPIRED');
    }

    // Business rule: the lab logs an access only under an active consent for the same purpose
    async LogAccess(ctx, logId, consentId, purpose) {
        this._onlyLab(ctx);
        const key = `ACCESS_${logId}`;
        if (await this._exists(ctx, key)) {
            throw new Error(`Access log ${logId} already exists`);
        }
        const consent = await this._get(ctx, `CONSENT_${consentId}`);
        if (consent.status !== 'GRANTED') {
            throw new Error(`Access refused: consent ${consentId} is ${consent.status}`);
        }
        if (this._now(ctx) >= Date.parse(consent.expiry)) {
            throw new Error(`Access refused: consent ${consentId} has expired`);
        }
        if (consent.purpose !== purpose) {
            throw new Error(`Access refused: consent ${consentId} does not cover ${purpose}`);
        }
        return this._put(ctx, key, {
            logId, consentId, datasetId: consent.datasetId, purpose,
            ts: new Date(this._now(ctx)).toISOString()
        });
    }

    async ReadAccessLog(ctx, logId) {
        return JSON.stringify(await this._get(ctx, `ACCESS_${logId}`));
    }

    async ReadDataset(ctx, datasetId) {
        return JSON.stringify(await this._get(ctx, `DATASET_${datasetId}`));
    }

    async GetConsentHistory(ctx, consentId) {
        const iterator = await ctx.stub.getHistoryForKey(`CONSENT_${consentId}`);
        const history = [];
        let res = await iterator.next();
        while (!res.done) {
            history.push({
                txId: res.value.txId,
                record: JSON.parse(Buffer.from(res.value.value).toString('utf8'))
            });
            res = await iterator.next();
        }
        await iterator.close();
        return JSON.stringify(history);
    }

    // ---- private data: only the hospital holds pseudonym -> patient ----

    // The patient data arrives in the transient map, so it is never written into the transaction
    async StorePatientMapping(ctx, patientPseudonym) {
        this._onlyHospital(ctx);
        const patient = ctx.stub.getTransient().get('patient');
        if (!patient) {
            throw new Error('Missing transient field "patient"');
        }
        const key = `PATIENT_${patientPseudonym}`;
        const existing = await ctx.stub.getPrivateDataHash('hospitalCollection', key);
        if (existing && existing.length > 0) {
            throw new Error(`A mapping for ${patientPseudonym} already exists`);
        }
        await ctx.stub.putPrivateData('hospitalCollection', key, Buffer.from(patient));
    }

    // No check here on purpose: Fabric itself refuses non-members (memberOnlyRead)
    async ReadPatientMapping(ctx, patientPseudonym) {
        const data = await ctx.stub.getPrivateData('hospitalCollection', `PATIENT_${patientPseudonym}`);
        if (!data || data.length === 0) {
            throw new Error(`No mapping for ${patientPseudonym}`);
        }
        return Buffer.from(data).toString();
    }

    // Anyone on the channel can see the hash, but not the data
    async GetPatientMappingHash(ctx, patientPseudonym) {
        const hash = await ctx.stub.getPrivateDataHash('hospitalCollection', `PATIENT_${patientPseudonym}`);
        if (!hash || hash.length === 0) {
            throw new Error(`No mapping for ${patientPseudonym}`);
        }
        return Buffer.from(hash).toString('hex');
    }

    // ---- private data shared by hospital and lab: where a dataset is, how many patients ----

    // Same pattern: details come in the transient map, only their hash goes on the chain
    async StoreDatasetDetails(ctx, datasetId) {
        this._onlyHospital(ctx);
        if (!await this._exists(ctx, `DATASET_${datasetId}`)) {
            throw new Error(`Dataset ${datasetId} does not exist`);
        }
        const details = ctx.stub.getTransient().get('details');
        if (!details) {
            throw new Error('Missing transient field "details"');
        }
        const key = `DETAILS_${datasetId}`;
        const existing = await ctx.stub.getPrivateDataHash('hospitalLabCollection', key);
        if (existing && existing.length > 0) {
            throw new Error(`Details for ${datasetId} already exist`);
        }
        await ctx.stub.putPrivateData('hospitalLabCollection', key, Buffer.from(details));
    }

    // Both organisations are members of this collection, so both can read
    async ReadDatasetDetails(ctx, datasetId) {
        const data = await ctx.stub.getPrivateData('hospitalLabCollection', `DETAILS_${datasetId}`);
        if (!data || data.length === 0) {
            throw new Error(`No details for ${datasetId}`);
        }
        return Buffer.from(data).toString();
    }

    async GetDatasetDetailsHash(ctx, datasetId) {
        const hash = await ctx.stub.getPrivateDataHash('hospitalLabCollection', `DETAILS_${datasetId}`);
        if (!hash || hash.length === 0) {
            throw new Error(`No details for ${datasetId}`);
        }
        return Buffer.from(hash).toString('hex');
    }

    // ---- helpers (names starting with _ cannot be called from outside) ----

    async _close(ctx, consentId, newStatus) {
        const key = `CONSENT_${consentId}`;
        const consent = await this._get(ctx, key);
        if (consent.status !== 'GRANTED') {
            throw new Error(`Consent ${consentId} is already ${consent.status}`);
        }
        consent.status = newStatus;
        return this._put(ctx, key, consent);
    }

    _onlyHospital(ctx) {
        if (ctx.clientIdentity.getMSPID() !== 'Org1MSP') {
            throw new Error('Only the hospital (Org1) can do this');
        }
    }

    _onlyLab(ctx) {
        if (ctx.clientIdentity.getMSPID() !== 'Org2MSP') {
            throw new Error('Only the lab (Org2) can do this');
        }
    }

    // Time of the transaction: identical on every peer, unlike new Date()
    _now(ctx) {
        return Number(ctx.stub.getTxTimestamp().seconds.toString()) * 1000;
    }

    async _exists(ctx, key) {
        const data = await ctx.stub.getState(key);
        return !!data && data.length > 0;
    }

    async _get(ctx, key) {
        const data = await ctx.stub.getState(key);
        if (!data || data.length === 0) {
            throw new Error(`${key} does not exist`);
        }
        return JSON.parse(data.toString());
    }

    async _put(ctx, key, record) {
        const json = stringify(sortKeysRecursive(record));
        await ctx.stub.putState(key, Buffer.from(json));
        return json;
    }
}

module.exports = ConsentContract;
