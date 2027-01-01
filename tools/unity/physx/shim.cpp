// A flat door to PhysX, the engine inside Unity's own physics, for UnityEngine.cs next to it.
#include <PxPhysicsAPI.h>
#include <unordered_set>
#include <vector>
#include <cstring>
using namespace physx;
#define API extern "C" __attribute__((visibility("default")))

static PxDefaultAllocator alloc;
static struct Loud : PxErrorCallback {
  void reportError(PxErrorCode::Enum c, const char* m, const char* f, int l) override {
    static int n = 0;
    if (n++ < 20) fprintf(stderr, "PhysX %d: %s (%s:%d)\n", int(c), m, f, l);
  }
} loud;
static PxFoundation* foundation;
static PxPhysics* physics;
static std::unordered_set<PxU64> apart;
static PxU32 shapes = 0;
static PxU64 both(PxU32 a, PxU32 b) { return a < b ? (PxU64(a) << 32 | b) : (PxU64(b) << 32 | a); }

static PxFilterFlags meets(PxFilterObjectAttributes, PxFilterData a, PxFilterObjectAttributes, PxFilterData b, PxPairFlags& flags, const void*, PxU32) {
  // Kinematic pairs are left out by the scene already. An ignored pair can be allowed again: see ignore().
  if (apart.count(both(a.word0, b.word0))) return PxFilterFlag::eSUPPRESS;
  flags = PxPairFlag::eCONTACT_DEFAULT | PxPairFlag::eDETECT_CCD_CONTACT;
  return PxFilterFlag::eDEFAULT;
}

API PxScene* scene_new() {
  if (!foundation) {
    foundation = PxCreateFoundation(PX_PHYSICS_VERSION, alloc, loud);
    physics = PxCreatePhysics(PX_PHYSICS_VERSION, *foundation, PxTolerancesScale());
    PxInitExtensions(*physics, nullptr);
  }
  PxSceneDesc d(physics->getTolerancesScale());
  d.gravity = PxVec3(0, -9.81f, 0);
  d.cpuDispatcher = PxDefaultCpuDispatcherCreate(0);
  d.filterShader = meets;
  d.bounceThresholdVelocity = 2;
  d.flags |= PxSceneFlag::eENABLE_CCD;
  return physics->createScene(d);
}
API void scene_step(PxScene* s, float dt) { s->simulate(dt); s->fetchResults(true); }
API void scene_free(PxScene* s) { s->release(); }

API PxMaterial* material(float s, float d, float b, int friction, int bounce) {
  auto m = physics->createMaterial(s, d, b);
  m->setFrictionCombineMode(PxCombineMode::Enum(friction));
  m->setRestitutionCombineMode(PxCombineMode::Enum(bounce));
  return m;
}
API void material_set(PxMaterial* m, float s, float d, float b) { m->setStaticFriction(s); m->setDynamicFriction(d); m->setRestitution(b); }

API PxRigidActor* actor_new(const PxTransform* at, bool still) {
  if (still) return physics->createRigidStatic(*at);
  auto a = physics->createRigidDynamic(*at);
  a->setSolverIterationCounts(6, 1);
  a->setMaxAngularVelocity(7);
  a->setMaxDepenetrationVelocity(10);
  a->setSleepThreshold(0.005f);
  a->setAngularDamping(0.05f);
  return a;
}
API void actor_in(PxScene* s, PxRigidActor* a, bool in) { if (in) s->addActor(*a); else s->removeActor(*a); }
API void actor_free(PxRigidActor* a) { a->release(); }
API void pose(PxRigidActor* a, PxTransform* out) { *out = a->getGlobalPose(); }
API void pose_set(PxRigidActor* a, const PxTransform* p) { a->setGlobalPose(p->getNormalized()); }

static PxGeometryHolder geometry(int kind, const float* s, PxConvexMesh* mesh) {
  switch (kind) {
    case 0: return PxBoxGeometry(s[0], s[1], s[2]);
    case 1: return PxSphereGeometry(s[0]);
    case 2: return PxCapsuleGeometry(s[0], s[1]);
    default: return PxConvexMeshGeometry(mesh);
  }
}
API PxConvexMesh* mesh(const PxVec3* p, int n) {
  PxConvexMeshDesc d;
  d.points.count = n; d.points.stride = sizeof(PxVec3); d.points.data = p;
  d.flags = PxConvexFlag::eCOMPUTE_CONVEX;
  return PxCreateConvexMesh(PxCookingParams(physics->getTolerancesScale()), d, physics->getPhysicsInsertionCallback());
}
API PxShape* shape_new(PxRigidActor* a, int kind, const float* size, PxConvexMesh* m, const PxTransform* local, PxMaterial* mat, PxU32* id) {
  auto g = geometry(kind, size, m);
  auto s = PxRigidActorExt::createExclusiveShape(*a, g.any(), *mat);
  s->setLocalPose(*local);
  s->setContactOffset(0.01f);
  s->setRestOffset(0);
  *id = ++shapes;
  s->setSimulationFilterData(PxFilterData(*id, 0, 0, 0));
  return s;
}
API void shape_free(PxRigidActor* a, PxShape* s) { a->detachShape(*s); }
API void ignore(PxScene* s, PxRigidActor* a, PxRigidActor* b, PxU32 x, PxU32 y, bool yes) {
  if (yes ? apart.insert(both(x, y)).second : apart.erase(both(x, y)) > 0) {
    if (a->getScene()) s->resetFiltering(*a);
    if (b->getScene()) s->resetFiltering(*b);
  }
}
API bool deep(int k0, const float* s0, PxConvexMesh* m0, const PxTransform* p0, int k1, const float* s1, PxConvexMesh* m1, const PxTransform* p1, PxVec3* dir, float* far) {
  return PxGeometryQuery::computePenetration(*dir, *far, geometry(k0, s0, m0).any(), *p0, geometry(k1, s1, m1).any(), *p1);
}

API void mass(PxRigidDynamic* a, float kg, const PxVec3* middle) {
  PxRigidBodyExt::setMassAndUpdateInertia(*a, kg);
  if (middle) a->setCMassLocalPose(PxTransform(*middle, a->getCMassLocalPose().q));
}
API void middle(PxRigidDynamic* a, PxVec3* out) { *out = a->getGlobalPose().transform(a->getCMassLocalPose().p); }
API void set(PxRigidDynamic* a, int what, float v, float w) {
  switch (what) {
    case 0: a->setLinearDamping(v); break;
    case 1: a->setAngularDamping(v); break;
    case 2: a->setMaxLinearVelocity(v); break;
    case 3: a->setMaxAngularVelocity(v); break;
    case 4: a->setMaxDepenetrationVelocity(v); break;
    case 5: a->setSolverIterationCounts(PxU32(v), PxU32(w)); break;
    case 6: a->setRigidBodyFlag(PxRigidBodyFlag::eKINEMATIC, v > 0); break;
    case 7:
      a->setRigidBodyFlag(PxRigidBodyFlag::eENABLE_CCD, v == 1 || v == 2);
      a->setRigidBodyFlag(PxRigidBodyFlag::eENABLE_SPECULATIVE_CCD, v == 3);
      break;
  }
}
API void speed(PxRigidDynamic* a, PxVec3* v, PxVec3* w) { *v = a->getLinearVelocity(); *w = a->getAngularVelocity(); }
API void speed_set(PxRigidDynamic* a, const PxVec3* v, const PxVec3* w) {
  if (a->getRigidBodyFlags() & PxRigidBodyFlag::eKINEMATIC) return;
  if (v) a->setLinearVelocity(*v);
  if (w) a->setAngularVelocity(*w);
}
API void push(PxRigidDynamic* a, const PxVec3* f, int mode, bool turn) {
  if (!a->getScene() || a->getRigidBodyFlags() & PxRigidBodyFlag::eKINEMATIC) return;
  if (turn) a->addTorque(*f, PxForceMode::Enum(mode)); else a->addForce(*f, PxForceMode::Enum(mode));
}
API void push_at(PxRigidDynamic* a, const PxVec3* f, const PxVec3* at, int mode) {
  if (!a->getScene() || a->getRigidBodyFlags() & PxRigidBodyFlag::eKINEMATIC) return;
  auto by = mode == PxForceMode::eVELOCITY_CHANGE || mode == PxForceMode::eACCELERATION ? a->getMass() : 1;
  PxRigidBodyExt::addForceAtPos(*a, *f * by, *at, mode == PxForceMode::eVELOCITY_CHANGE ? PxForceMode::eIMPULSE : mode == PxForceMode::eACCELERATION ? PxForceMode::eFORCE : PxForceMode::Enum(mode));
}
API void go(PxRigidDynamic* a, const PxTransform* to) { if (a->getScene()) a->setKinematicTarget(to->getNormalized()); }
API bool asleep(PxRigidDynamic* a) { return !a->getScene() || a->isSleeping(); }
API void sleep(PxRigidDynamic* a) { if (a->getScene() && !(a->getRigidBodyFlags() & PxRigidBodyFlag::eKINEMATIC)) a->putToSleep(); }

// limits: twist from and to, swing y, swing z (radians). All three ways of moving are locked.
API void joint(PxRigidDynamic* a, const PxTransform* la, PxRigidDynamic* b, const PxTransform* lb, const float* limits, float near) {
  auto j = PxD6JointCreate(*physics, a, *la, b, *lb);
  j->setMotion(PxD6Axis::eTWIST, PxD6Motion::eLIMITED);
  j->setMotion(PxD6Axis::eSWING1, PxD6Motion::eLIMITED);
  j->setMotion(PxD6Axis::eSWING2, PxD6Motion::eLIMITED);
  j->setTwistLimit(PxJointAngularLimitPair(limits[0], limits[1]));
  j->setSwingLimit(PxJointLimitCone(limits[2], limits[3]));
  j->setProjectionLinearTolerance(near);
  j->setConstraintFlag(PxConstraintFlag::ePROJECTION, true);
}
