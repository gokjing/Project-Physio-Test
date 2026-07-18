import assert from 'node:assert';

const BASE_URL = 'http://127.0.0.1:5180';
const MOCK_USER_ID = 'a7c1e5b8-d218-4221-a1e1-e9458e0a29f9'; // Super Admin seed user

async function request(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const headers = {
    'Content-Type': 'application/json',
    'x-mock-user-id': MOCK_USER_ID,
    ...options.headers,
  };
  
  const response = await fetch(url, {
    ...options,
    headers,
  });

  const text = await response.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch (err) {
    console.error(`Failed to parse JSON response from ${path}:`, text);
    throw err;
  }

  return {
    status: response.status,
    data: json?.data,
    meta: json?.meta,
    error: json?.error,
  };
}

async function runTests() {
  console.log('ðŸš€ Starting CRM API Integration Tests...\n');

  let testPartnerId = null;
  let testContactId = null;
  let testActivityId = null;
  let testOpportunityId = null;
  let testTaskId = null;

  try {
    // ==========================================
    // 1. WP-04: CRM Partners Endpoints
    // ==========================================
    console.log('--- Testing WP-04: CRM Partners ---');
    
    // Create partner
    const createPartnerRes = await request('/api/crm/partners', {
      method: 'POST',
      body: JSON.stringify({
        company_name: 'Apex Biotech Inc',
        industry: 'Healthcare',
        partner_type: 'affiliate',
        address: '100 Health Way, Medical District',
        website: 'https://apexbiotech.com',
        notes: 'Promising biotech lead referred by Dr. Smith',
      }),
    });
    if (createPartnerRes.status !== 201) {
      console.error('âŒ Partner creation failed. Response:', createPartnerRes);
    }
    assert.strictEqual(createPartnerRes.status, 201, 'Expected 201 Created status code');
    assert.ok(createPartnerRes.data.id, 'Expected returned partner to have an ID');
    testPartnerId = createPartnerRes.data.id;
    console.log(`âœ… Partner created successfully with ID: ${testPartnerId}`);

    // List partners
    const listPartnersRes = await request('/api/crm/partners');
    assert.strictEqual(listPartnersRes.status, 200, 'Expected 200 OK status code');
    assert.ok(Array.isArray(listPartnersRes.data), 'Expected data to be an array of partners');
    const partnerExists = listPartnersRes.data.some(p => p.id === testPartnerId);
    assert.ok(partnerExists, 'Expected newly created partner to be in the partners list');
    console.log('âœ… List partners returned successfully and includes the test partner');

    // Get single partner
    const getPartnerRes = await request(`/api/crm/partners/${testPartnerId}`);
    assert.strictEqual(getPartnerRes.status, 200, 'Expected 200 OK status code');
    assert.strictEqual(getPartnerRes.data.company_name, 'Apex Biotech Inc', 'Expected company name to match');
    assert.ok(getPartnerRes.data.counts, 'Expected single partner details to return linked counts');
    console.log('âœ… Single partner details retrieved successfully');

    // Update partner
    const updatePartnerRes = await request(`/api/crm/partners/${testPartnerId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        company_name: 'Apex Biotech International',
        industry: 'Biotechnology',
      }),
    });
    assert.strictEqual(updatePartnerRes.status, 200, 'Expected 200 OK status code');
    assert.strictEqual(updatePartnerRes.data.company_name, 'Apex Biotech International', 'Expected updated name to match');
    console.log('âœ… Partner updated successfully');

    // ==========================================
    // 2. WP-05: CRM Contacts Endpoints
    // ==========================================
    console.log('\n--- Testing WP-05: CRM Contacts ---');

    // Create contact linked to the test partner
    const createContactRes = await request('/api/crm/contacts', {
      method: 'POST',
      body: JSON.stringify({
        partner_id: testPartnerId,
        first_name: 'Alice',
        last_name: 'Vance',
        email: 'alice.vance@apexbiotech.com',
        phone: '+1-555-0199',
        job_title: 'Director of Partnerships',
        notes: 'Primary point of contact for clinical trials.',
      }),
    });
    assert.strictEqual(createContactRes.status, 201, 'Expected 201 Created status code');
    assert.ok(createContactRes.data.id, 'Expected returned contact to have an ID');
    testContactId = createContactRes.data.id;
    console.log(`âœ… Contact created successfully with ID: ${testContactId}`);

    // List contacts
    const listContactsRes = await request('/api/crm/contacts');
    assert.strictEqual(listContactsRes.status, 200, 'Expected 200 OK status code');
    assert.ok(Array.isArray(listContactsRes.data), 'Expected data to be an array of contacts');
    const contactExists = listContactsRes.data.some(c => c.id === testContactId);
    assert.ok(contactExists, 'Expected newly created contact to be in the contacts list');
    console.log('âœ… List contacts returned successfully and includes the test contact');

    // Get single contact
    const getContactRes = await request(`/api/crm/contacts/${testContactId}`);
    assert.strictEqual(getContactRes.status, 200, 'Expected 200 OK');
    assert.strictEqual(getContactRes.data.first_name, 'Alice', 'Expected contact name to match');
    assert.strictEqual(getContactRes.data.partner_name, 'Apex Biotech International', 'Expected joined partner name to be populated');
    console.log('âœ… Single contact retrieved successfully with joined partner name');

    // Update contact
    const updateContactRes = await request(`/api/crm/contacts/${testContactId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        first_name: 'Dr. Alice',
        job_title: 'VP of Global Partnerships',
      }),
    });
    assert.strictEqual(updateContactRes.status, 200, 'Expected 200 OK');
    assert.strictEqual(updateContactRes.data.first_name, 'Dr. Alice', 'Expected updated first name to match');
    console.log('âœ… Contact updated successfully');

    // ==========================================
    // 3. WP-06: CRM Calendar Endpoints
    // ==========================================
    console.log('\n--- Testing WP-06: CRM Calendar ---');

    // Create calendar event
    const startTime = new Date();
    startTime.setDate(startTime.getDate() + 1); // tomorrow
    const endTime = new Date(startTime.getTime() + 60 * 60 * 1000); // 1 hour later
    
    const createActivityRes = await request('/api/crm/calendar', {
      method: 'POST',
      body: JSON.stringify({
        partner_id: testPartnerId,
        contact_id: testContactId,
        title: 'Initial Partnership Alignment Call',
        type: 'meeting',
        status: 'planned',
        start_time: startTime.toISOString(),
        end_time: endTime.toISOString(),
        location_text: 'Google Meet',
        notes: 'Discussion about co-branded clinical rehabilitation therapies.',
      }),
    });
    assert.strictEqual(createActivityRes.status, 201, 'Expected 201 Created status code');
    assert.ok(createActivityRes.data.id, 'Expected activity to have an ID');
    testActivityId = createActivityRes.data.id;
    console.log(`âœ… Calendar event/activity created successfully with ID: ${testActivityId}`);

    // List calendar events with range filter
    const rangeStart = new Date();
    const rangeEnd = new Date();
    rangeEnd.setDate(rangeEnd.getDate() + 7); // next 7 days
    
    const listCalendarRes = await request(
      `/api/crm/calendar?from=${encodeURIComponent(rangeStart.toISOString())}&to=${encodeURIComponent(rangeEnd.toISOString())}`
    );
    assert.strictEqual(listCalendarRes.status, 200, 'Expected 200 OK status code');
    assert.ok(Array.isArray(listCalendarRes.data), 'Expected calendar data to be an array of activities');
    const activityExists = listCalendarRes.data.some(a => a.id === testActivityId);
    assert.ok(activityExists, 'Expected newly created activity to be returned within range search');
    console.log('âœ… List calendar activities returned successfully within range query');

    // Get single activity
    const getActivityRes = await request(`/api/crm/calendar/${testActivityId}`);
    assert.strictEqual(getActivityRes.status, 200, 'Expected 200 OK');
    assert.strictEqual(getActivityRes.data.title, 'Initial Partnership Alignment Call', 'Expected activity title to match');
    console.log('âœ… Single calendar activity retrieved successfully');

    // Update activity
    const updateActivityRes = await request(`/api/crm/calendar/${testActivityId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        title: 'Rescheduled Alignment Call',
        status: 'completed',
      }),
    });
    assert.strictEqual(updateActivityRes.status, 200, 'Expected 200 OK');
    assert.strictEqual(updateActivityRes.data.title, 'Rescheduled Alignment Call', 'Expected updated title to match');
    console.log('âœ… Calendar activity updated successfully');

    // ==========================================
    // 4. CRM Pipeline Endpoints
    // ==========================================
    console.log('\n--- Testing CRM Pipeline ---');

    // Create pipeline opportunity
    const createOppRes = await request('/api/crm/pipeline', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Apex Pilot Program Contract',
        stage: 'first_contact',
        value: 12500.00,
        probability: 60,
        partner_id: testPartnerId,
        contact_id: testContactId,
        notes: 'Target pilot program with 3 orthopedic specialists.',
      }),
    });
    assert.strictEqual(createOppRes.status, 201, 'Expected 201 Created status code');
    assert.ok(createOppRes.data.id, 'Expected opportunity to have an ID');
    testOpportunityId = createOppRes.data.id;
    console.log(`âœ… Pipeline opportunity created successfully with ID: ${testOpportunityId}`);

    // Get Pipeline grouped stages view
    const getPipelineRes = await request('/api/crm/pipeline');
    assert.strictEqual(getPipelineRes.status, 200, 'Expected 200 OK');
    assert.ok(getPipelineRes.data.stages, 'Expected stages map to exist');
    assert.ok(getPipelineRes.data.stages.first_contact, 'Expected first_contact stage to exist');
    const oppExistsInPipeline = getPipelineRes.data.stages.first_contact.opportunities.some(o => o.id === testOpportunityId);
    assert.ok(oppExistsInPipeline, 'Expected newly created opportunity to exist in the pipeline grouped view');
    console.log('âœ… Pipeline view loaded successfully with correct stage groupings and aggregates');

    // Get single opportunity
    const getOppDetailsRes = await request(`/api/crm/pipeline/${testOpportunityId}`);
    assert.strictEqual(getOppDetailsRes.status, 200, 'Expected 200 OK');
    assert.strictEqual(getOppDetailsRes.data.title, 'Apex Pilot Program Contract', 'Expected title to match');
    console.log('âœ… Single opportunity details retrieved successfully');

    // Update opportunity stage (simulate updating the pipeline)
    const updateOppRes = await request(`/api/crm/pipeline/${testOpportunityId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        stage: 'discussion',
        probability: 80,
      }),
    });
    assert.strictEqual(updateOppRes.status, 200, 'Expected 200 OK');
    assert.strictEqual(updateOppRes.data.stage, 'discussion', 'Expected stage to update');
    assert.strictEqual(updateOppRes.data.probability, 80, 'Expected probability to update');
    console.log('âœ… Opportunity stage and probability updated successfully (drag-and-drop simulated)');

    // ==========================================
    // 5. WP-08: CRM Tasks Endpoints
    // ==========================================
    console.log('\n--- Testing WP-08: CRM Tasks ---');

    // Create task
    const createTaskRes = await request('/api/crm/tasks', {
      method: 'POST',
      body: JSON.stringify({
        partner_id: testPartnerId,
        contact_id: testContactId,
        opportunity_id: testOpportunityId,
        assigned_to: MOCK_USER_ID,
        title: 'Draft pilot agreement proposal document',
        description: 'Prepare terms focusing on joint scheduling and therapists allocation.',
        status: 'todo',
        priority: 'high',
        due_date: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 3 days from now
      }),
    });
    assert.strictEqual(createTaskRes.status, 201, 'Expected 201 Created status code');
    assert.ok(createTaskRes.data.id, 'Expected task to have an ID');
    testTaskId = createTaskRes.data.id;
    console.log(`âœ… CRM Task created successfully with ID: ${testTaskId}`);

    // List tasks
    const listTasksRes = await request('/api/crm/tasks?status=todo');
    assert.strictEqual(listTasksRes.status, 200, 'Expected 200 OK');
    assert.ok(Array.isArray(listTasksRes.data), 'Expected tasks list to be an array');
    const taskExists = listTasksRes.data.some(t => t.id === testTaskId);
    assert.ok(taskExists, 'Expected newly created task to be in the filtered tasks list');
    console.log('âœ… List tasks retrieved and filtered successfully');

    // Get single task
    const getTaskRes = await request(`/api/crm/tasks/${testTaskId}`);
    assert.strictEqual(getTaskRes.status, 200, 'Expected 200 OK');
    assert.strictEqual(getTaskRes.data.title, 'Draft pilot agreement proposal document', 'Expected task title to match');
    console.log('âœ… Single task details retrieved successfully');

    // Update task
    const updateTaskRes = await request(`/api/crm/tasks/${testTaskId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'in_progress',
      }),
    });
    assert.strictEqual(updateTaskRes.status, 200, 'Expected 200 OK');
    assert.strictEqual(updateTaskRes.data.status, 'in_progress', 'Expected updated status to match');
    console.log('âœ… CRM Task updated successfully');

    // ==========================================
    // 6. WP-15: CRM Reports & Aggregations
    // ==========================================
    console.log('\n--- Testing WP-15: CRM Reports ---');

    // Pipeline Report
    const pipelineReport = await request('/api/crm/reports?type=pipeline');
    assert.strictEqual(pipelineReport.status, 200, 'Expected 200 OK');
    assert.ok(pipelineReport.data.weightedValue !== undefined, 'Expected pipeline report to return weightedValue');
    console.log('âœ… Pipeline Won/Lost and Stage Conversion report returned successfully');

    // Partners Activity Report
    const partnersReport = await request('/api/crm/reports?type=partners');
    assert.strictEqual(partnersReport.status, 200, 'Expected 200 OK');
    assert.ok(Array.isArray(partnersReport.data), 'Expected partners activity report to return an array');
    console.log('âœ… Partner Activity and engagement ranking report returned successfully');

    // Contact Coverage Report
    const coverageReport = await request('/api/crm/reports?type=coverage');
    assert.strictEqual(coverageReport.status, 200, 'Expected 200 OK');
    assert.ok(coverageReport.data.coverageRatio !== undefined, 'Expected contact coverage ratio to exist');
    assert.ok(Array.isArray(coverageReport.data.orphanedAccounts), 'Expected orphaned accounts array to exist');
    console.log('âœ… Contact Coverage and Orphaned Accounts report returned successfully');

    // Tasks Completion Report
    const tasksReport = await request('/api/crm/reports?type=tasks');
    assert.strictEqual(tasksReport.status, 200, 'Expected 200 OK');
    assert.ok(tasksReport.data.completionRate !== undefined, 'Expected tasks report to return completionRate');
    console.log('âœ… Task Completion Rates and priority bottlenecks report returned successfully');

    // ==========================================
    // 7. Cleanup & Archiving Checks
    // ==========================================
    console.log('\n--- Testing Cleanup, Deletions and Soft Deletes ---');

    // Delete task
    const deleteTaskRes = await request(`/api/crm/tasks/${testTaskId}`, { method: 'DELETE' });
    assert.strictEqual(deleteTaskRes.status, 200, 'Expected 200 OK on deleting task');
    
    // Verify task is gone
    const checkTaskRes = await request(`/api/crm/tasks/${testTaskId}`);
    assert.strictEqual(checkTaskRes.status, 404, 'Expected 404 Not Found on deleted task');
    console.log('âœ… Task hard deletion verified successfully');

    // Delete opportunity
    const deleteOppRes = await request(`/api/crm/pipeline/${testOpportunityId}`, { method: 'DELETE' });
    assert.strictEqual(deleteOppRes.status, 200, 'Expected 200 OK on deleting opportunity');

    // Verify opportunity is gone
    const checkOppRes = await request(`/api/crm/pipeline/${testOpportunityId}`);
    assert.strictEqual(checkOppRes.status, 404, 'Expected 404 Not Found on deleted opportunity');
    console.log('âœ… Opportunity hard deletion verified successfully');

    // Delete/Archive activity
    const deleteActivityRes = await request(`/api/crm/calendar/${testActivityId}`, { method: 'DELETE' });
    assert.strictEqual(deleteActivityRes.status, 200, 'Expected 200 OK on deleting calendar activity');

    const checkActivityRes = await request(`/api/crm/calendar/${testActivityId}`);
    assert.strictEqual(checkActivityRes.status, 404, 'Expected 404 Not Found on deleted calendar activity');
    console.log('âœ… Calendar activity hard deletion verified successfully');

    // Delete contact (should soft delete by setting status = 'archived')
    const deleteContactRes = await request(`/api/crm/contacts/${testContactId}`, { method: 'DELETE' });
    assert.strictEqual(deleteContactRes.status, 200, 'Expected 200 OK on deleting contact');
    assert.strictEqual(deleteContactRes.data.status, 'archived', 'Expected deleted contact status to be set to archived (soft-deleted)');

    // Verification of list contacts doesn't return archived contacts by default
    const checkContactsList = await request('/api/crm/contacts');
    const contactStillReturned = checkContactsList.data.some(c => c.id === testContactId);
    assert.ok(!contactStillReturned, 'Expected soft-deleted contact to be filtered out of default active list');
    console.log('âœ… Contact soft deletion and exclusion from default lists verified successfully');

    // Delete partner (should soft delete by setting status = 'archived')
    const deletePartnerRes = await request(`/api/crm/partners/${testPartnerId}`, { method: 'DELETE' });
    assert.strictEqual(deletePartnerRes.status, 200, 'Expected 200 OK on deleting partner');
    assert.strictEqual(deletePartnerRes.data.status, 'archived', 'Expected deleted partner status to be set to archived (soft-deleted)');

    // Verification of list partners doesn't return archived partners by default
    const checkPartnersList = await request('/api/crm/partners');
    const partnerStillReturned = checkPartnersList.data.some(p => p.id === testPartnerId);
    assert.ok(!partnerStillReturned, 'Expected soft-deleted partner to be filtered out of default active list');
    console.log('âœ… Partner soft deletion and exclusion from default lists verified successfully');

    console.log('\nðŸŽ‰ ALL CRM BACKEND INTEGRATION TESTS COMPLETED SUCCESSFULLY! ðŸŽ‰');

  } catch (error) {
    console.error('\nâŒ INTEGRATION TEST FAILED:', error);
    process.exit(1);
  }
}

runTests();
