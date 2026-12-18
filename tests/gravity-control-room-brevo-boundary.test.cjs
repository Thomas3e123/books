'use strict';
// Fake-provider only: no Brevo request, Identity login, database or live email.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.resolve(__dirname,'../functions/gravity-control-room-email/index.mjs'),'utf8');
const dbImport="import { getDatabase } from '@netlify/database';";
const sharedImport="import { authorizeOwner, env, fail, ownerEmails, reply, sameOrigin } from '../../netlify/lib/gravity-control-room-twilio.mjs';";
assert.ok(src.includes(dbImport)&&src.includes(sharedImport),'Email provider boundary changed; review harness');
const mocks=String.raw