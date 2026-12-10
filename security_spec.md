# VENDLY Security Specification (Phase 0: Payload-First TDD)

## 1. Data Invariants
1. **Strict Store Isolation**: Every store document `/stores/{storeId}` and all subcollections (`staff`, `catalog`, `shifts`, `orders`) can only be read, listed, created, updated, or deleted when `request.auth != null`, `request.auth.uid == storeId`, and `ownerId == request.auth.uid`.
2. **Master Gate Integrity**: Subcollection documents (`staff`, `catalog`, `shifts`, `orders`) cannot exist without an existing parent `/stores/{storeId}` owned by `request.auth.uid`.
3. **Shift Terminal Lock**: A `RegisterShift` with `status == 'closed'` is immutable and cannot be updated once closed.
4. **Order Terminal Lock & Atomic Shift Existence**: An `OrderRecord` must reference an existing `shiftId` in `/stores/{storeId}/shifts/{shiftId}` on create, and once an order reaches `status == 'refunded'` or `status == 'voided'`, no further updates are permitted.
5. **Bounded Arrays & Temporal Integrity**: Order `items` (1..50) and `payments` (1..4) are strictly bounded and type-checked. `createdAt`/`openedAt` and `updatedAt` must match `request.time` on creation and `updatedAt == request.time` on update.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Cross-Tenant Read**: User B (`uid_b`) attempts `get(/stores/uid_a/orders/ord_1)`.
2. **Cross-Tenant Write**: User B (`uid_b`) attempts `create(/stores/uid_a/catalog/item_x)` with `ownerId: 'uid_b'`.
3. **Identity Spoofing on Create**: User A (`uid_a`) creates `/stores/uid_a/catalog/item_x` with `ownerId: 'uid_b'`.
4. **Unauthenticated Access**: Unauthenticated caller (`request.auth == null`) attempts to read or create `/stores/uid_a`.
5. **Shadow / Ghost Field Injection**: User A creates `/stores/uid_a` with extra key `isAdmin: true`.
6. **ID Poisoning**: User A writes `/stores/uid_a/catalog/bad$id!with*spaces` or a >128 char ID.
7. **Client Timestamp Spoofing**: User A creates an order with `createdAt` set to a backdated client timestamp instead of `request.time`.
8. **Immutable Field Mutation**: User A updates an order attempting to mutate `createdAt`, `orderNumber`, or `ownerId`.
9. **Closed Shift Mutation**: User A attempts to update `expectedCash` on a shift whose `status` is already `'closed'`.
10. **Voided Order Mutation**: User A attempts to change a `'voided'` order back to `'completed'`.
11. **Oversized Order Array Attack**: User A submits an order with 51 items (`items.size() > 50`) or 0 items (`items.size() == 0`).
12. **Type Poisoning on Update**: User A updates a catalog item with `price: "free"` (string instead of number) or negative `price: -5`.
