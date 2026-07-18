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
  console.log('🚀 Starting Admin User Deletion API Integration Tests...\n');

  try {
    // 1. Create a temporary user to test deletion
    console.log('Step 1: Creating a test user...');
    const createUserRes = await request('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify({
        email: 'test.delete.user@primemotion.com',
        full_name: 'Test Delete User',
        role: 'staff',
        location_id: 'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
        send_invite: false,
        email_confirm: true,
        password: 'Password123!',
        permissions: ['account.read']
      }),
    });

    if (createUserRes.status !== 201) {
      console.error('❌ User creation failed. Response:', createUserRes);
    }
    assert.strictEqual(createUserRes.status, 201, 'Expected 201 Created status code');
    assert.ok(createUserRes.data.id, 'Expected returned user to have an ID');
    const testUserId = createUserRes.data.id;
    console.log(`✅ User created successfully with ID: ${testUserId}`);

    // 2. Delete the newly created user
    console.log('\nStep 2: Deleting the test user...');
    const deleteUserRes = await request(`/api/admin/users/${testUserId}`, {
      method: 'DELETE',
    });
    
    assert.strictEqual(deleteUserRes.status, 200, 'Expected 200 OK status code');
    assert.ok(deleteUserRes.data.success, 'Expected success property to be true');
    console.log('✅ User deleted successfully');

    // 3. Try to delete the same user again (should fail with 404)
    console.log('\nStep 3: Trying to delete already deleted user...');
    const deleteAgainRes = await request(`/api/admin/users/${testUserId}`, {
      method: 'DELETE',
    });
    assert.strictEqual(deleteAgainRes.status, 404, 'Expected 404 Not Found status code');
    console.log('✅ Re-deletion correctly rejected with 404');

    // 4. Try to delete oneself (should fail with 400 Validation Error)
    console.log('\nStep 4: Trying to delete oneself...');
    const deleteSelfRes = await request(`/api/admin/users/${MOCK_USER_ID}`, {
      method: 'DELETE',
    });
    assert.strictEqual(deleteSelfRes.status, 400, 'Expected 400 Bad Request status code for self-deletion');
    assert.ok(deleteSelfRes.error.message.includes('own account'), 'Expected error message regarding self-deletion');
    console.log('✅ Self-deletion correctly rejected with 400');

    console.log('\n🎉 ALL ADMIN USER DELETION API TESTS COMPLETED SUCCESSFULLY! 🎉');
  } catch (error) {
    console.error('\n❌ INTEGRATION TEST FAILED:', error);
    process.exit(1);
  }
}

runTests();
