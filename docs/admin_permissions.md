# Admin Accounts and Function Permissions

Admins manage accounts and per-user backend function grants through `/api/admin/*`.

## Account Rules

- User creation is restricted exclusively to `super_admin` accounts. Standard `admin` accounts cannot create new users.
- `super_admin` can create any role and may pass `location_id`.
- `super_admin` and `admin` bypass per-function grant checks for their own backend work.
- New `manager` and `staff` accounts receive role defaults unless `permissions` is passed during creation.
- Employee document read access is part of the `manager` and `staff` defaults; clinic booking oversight is part of the `manager` default.

## Endpoints

### Permission Catalog

`GET /api/admin/permissions`

Returns every permission key an admin can grant.

### List Users

`GET /api/admin/users?page=1&limit=20`

`super_admin` may add `location_id=UUID`.

### Create User (Super Admin Only)

`POST /api/admin/users`

```json
{
  "email": "staff@example.com",
  "password": "ChangeMe123!",
  "full_name": "Clinic Staff",
  "role": "staff",
  "permissions": [
    "crm.partners.read",
    "crm.contacts.read",
    "analytics.overview.read",
    "documents.read"
  ]
}
```

Omit `permissions` to use the role defaults.

### Replace User Permissions

`PATCH /api/admin/users/:id/permissions`

```json
{
  "permissions": [
    "crm.partners.read",
    "crm.partners.write",
    "crm.contacts.read",
    "clinics.read"
  ]
}
```

The patch replaces the user's current function grants.
