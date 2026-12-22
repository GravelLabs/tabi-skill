#!/usr/bin/env node
// Put a rigged Tabi garment on a Mixamo character and write one GLB.
//   node dress.mjs character.glb garment.glb [garment.glb ...] dressed.glb
// List garments in the order they go on: pants, then the hoodie over them.
// Add --ease 1.1 to loosen every garment around the body, or 0.9 to tighten it.
// No packages, key or network. The character keeps its mesh, clips and
// materials. Import the result in any engine.
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const aligned = (n) => (n + 3) & ~3;
function open(file) {
  const bytes = Buffer.from(file.buffer, file.byteOffset, file.byteLength);
  if (bytes.length < 28 || bytes.readUInt32LE(0) !== 0x46546c67)
    throw Error("Expected a binary glTF (.glb) file.");
  const length = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + length).toString("utf8"));
  if (gltf.buffers?.length !== 1 || gltf.buffers[0].uri)
    throw Error("Expected one GLB with its data inside it.");
  // A copy, because fitting moves the garment's points.
  return { gltf, bin: Buffer.from(bytes.subarray(28 + length)) };
}

// Matrices are glTF's: sixteen numbers, column by column.
const multiply = (a, b) =>
  Array.from({ length: 16 }, (_, i) => {
    const row = i % 4;
    const column = i - row;
    return [0, 1, 2, 3].reduce((n, k) => n + a[row + k * 4] * b[column + k], 0);
  });
function invert(m) {
  const [a, b, c, , d, e, f, , g, h, i, , x, y, z] = m;
  const A = e * i - f * h;
  const B = f * g - d * i;
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (!det) throw Error("A joint has no size.");
  const r = [
    A,
    c * h - b * i,
    b * f - c * e,
    0,
    B,
    a * i - c * g,
    c * d - a * f,
    0,
    C,
    b * g - a * h,
    a * e - b * d,
    0,
  ].map((n) => n / det);
  const move = (k) => -(r[k] * x + r[k + 4] * y + r[k + 8] * z);
  return [...r, move(0), move(1), move(2), 1];
}
function local(node) {
  if (node.matrix) return node.matrix;
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  return [
    (1 - 2 * (y * y + z * z)) * sx,
    2 * (x * y + z * w) * sx,
    2 * (x * z - y * w) * sx,
    0,
    2 * (x * y - z * w) * sy,
    (1 - 2 * (x * x + z * z)) * sy,
    2 * (y * z + x * w) * sy,
    0,
    2 * (x * z + y * w) * sz,
    2 * (y * z - x * w) * sz,
    (1 - 2 * (x * x + y * y)) * sz,
    0,
    ...(node.translation ?? [0, 0, 0]),
    1,
  ];
}
function worlds({ nodes }) {
  const parent = new Map(
    nodes.flatMap((n, i) => (n.children ?? []).map((child) => [child, i])),
  );
  const done = [];
  const world = (i) =>
    (done[i] ??= parent.has(i)
      ? multiply(world(parent.get(i)), local(nodes[i]))
      : local(nodes[i]));
  return nodes.map((node, i) => world(i));
}
function inverseBinds({ gltf, bin }, skin) {
  const accessor = gltf.accessors[skin.inverseBindMatrices];
  const { byteOffset = 0, byteStride = 64 } =
    gltf.bufferViews[accessor.bufferView];
  const start = byteOffset + (accessor.byteOffset ?? 0);
  return skin.joints.map((joint, j) =>
    Array.from({ length: 16 }, (_, k) =>
      bin.readFloatLE(start + j * byteStride + k * 4),
    ),
  );
}
// "mixamorig:Hips", "mixamorig1:Hips" and Godot's "mixamorig_Hips" are one bone.
const plain = (name = "") => name.replace(/^.*mixamorig\d*[:_]?/, "");
/** Where each joint stood when the skin was bound, by plain name. */
function bound(file, skin) {
  const world = worlds(file.gltf);
  const inverse = inverseBinds(file, skin);
  const hips = skin.joints.findIndex(
    (n) => plain(file.gltf.nodes[n].name) === "Hips",
  );
  if (hips < 0) return undefined;
  // The file may be saved mid-stride. The skin itself remembers its pose.
  const mesh = multiply(world[skin.joints[hips]], inverse[hips]);
  const joints = new Map(
    skin.joints.map((node, j) => [
      plain(file.gltf.nodes[node].name),
      { node, matrix: multiply(mesh, invert(inverse[j])) },
    ]),
  );
  return { joints, mesh };
}

const at = (joint) => joint.matrix.slice(12, 15);
const minus = (a, b) => a.map((n, i) => n - b[i]);
const size = (v) => Math.hypot(...v);
const unit = (v) => v.map((n) => n / size(v));
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0);
/** Which way a body faces and how big it is, from its own joints. */
function stance(joints, whose) {
  const get = (name) => {
    const joint = joints.get(name);
    if (!joint) throw Error(`The ${whose} has no ${name} joint.`);
    return at(joint);
  };
  const across = minus(get("LeftArm"), get("RightArm"));
  const spine = minus(get("Neck"), get("Hips"));
  const left = unit(across);
  const forward = unit(cross(left, spine));
  for (const side of ["Left", "Right"]) {
    const arm = unit(minus(get(side + "Hand"), get(side + "Arm")));
    if (Math.abs(dot(arm, left)) < 0.94)
      throw Error(
        `The ${whose} was not bound in a T-pose. Re-export it from Mixamo in T-pose.`,
      );
  }
  const up = cross(forward, left);
  return {
    left,
    up,
    forward,
    neck: get("Neck"),
    axes: [...left, 0, ...up, 0, ...forward, 0, 0, 0, 0, 1],
    across: size(across),
    torso: size(spine),
    upper: size(minus(get("LeftForeArm"), get("LeftArm"))),
    lower: size(minus(get("LeftHand"), get("LeftForeArm"))),
    thigh: size(minus(get("LeftLeg"), get("LeftUpLeg"))),
    shin: size(minus(get("LeftFoot"), get("LeftLeg"))),
  };
}

// Garments are fitted on Mixamo's X Bot. Metres between its joints, and its
// trunk's width plus depth.
const X_BOT = {
  across: 0.303,
  torso: 0.463,
  upper: 0.278,
  lower: 0.283,
  thigh: 0.444,
  shin: 0.444,
  girth: 0.519,
};
/** One way to read any vertex attribute or index list, or undefined when it is compressed. */
function reader({ gltf, bin }, index) {
  const a = gltf.accessors[index];
  const v = gltf.bufferViews[a?.bufferView];
  if (!v || v.buffer !== 0 || v.extensions || a.sparse) return undefined;
  const [bytes, get] = {
    5121: [1, "readUInt8"],
    5123: [2, "readUInt16LE"],
    5125: [4, "readUInt32LE"],
    5126: [4, "readFloatLE"],
  }[a.componentType] ?? [0, ""];
  if (!bytes) return undefined;
  const start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const width = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const stride = v.byteStride ?? bytes * width;
  return {
    count: a.count,
    float: bytes === 4 && a.componentType === 5126,
    get: (i, k = 0) => bin[get](start + i * stride + k * bytes),
  };
}
const transform = (m, [x, y, z]) =>
  [0, 1, 2].map((k) => m[k] * x + m[k + 4] * y + m[k + 8] * z + m[k + 12]);
/** From the neck joint: how far to the wearer's left, up and forward. */
const place = ({ left, up, forward, neck }, point) => {
  const from = minus(point, neck);
  return [dot(from, left), dot(from, up), dot(from, forward)];
};

/** The character's skin as triangles in its T-pose, or undefined when its mesh is compressed. */
function surface(file, skins, theirs, stood) {
  const { gltf } = file;
  const triangles = [];
  for (const node of gltf.nodes) {
    const body = skins[node.skin];
    if (!body || node.mesh === undefined) continue;
    const names = gltf.skins[node.skin].joints.map((n) =>
      plain(gltf.nodes[n].name),
    );
    // Clothes from an earlier run were bound with their arms down, so stand
    // every joint where the character's own is.
    const inverse = inverseBinds(file, gltf.skins[node.skin]);
    const stands = names.map((name, j) =>
      stood.has(name)
        ? multiply(stood.get(name).matrix, inverse[j])
        : body.mesh,
    );
    for (const primitive of gltf.meshes[node.mesh].primitives) {
      const { POSITION, JOINTS_0, WEIGHTS_0 } = primitive.attributes;
      const position = reader(file, POSITION);
      const joint = reader(file, JOINTS_0);
      const weight = reader(file, WEIGHTS_0);
      const indices =
        primitive.indices === undefined
          ? { count: position?.count, get: (i) => i }
          : reader(file, primitive.indices);
      if (!position?.float || !joint || !weight || !indices) return undefined;
      if ((primitive.mode ?? 4) !== 4) continue;
      const vertices = Array.from({ length: position.count }, (_, i) => {
        const [most] = [0, 1, 2, 3].sort(
          (a, b) => weight.get(i, b) - weight.get(i, a),
        );
        const own = [0, 1, 2].map((k) => position.get(i, k));
        const point = [0, 0, 0];
        let total = 0;
        for (const k of [0, 1, 2, 3]) {
          const share = weight.get(i, k);
          if (!share) continue;
          total += share;
          const moved = transform(stands[joint.get(i, k)], own);
          for (const n of [0, 1, 2]) point[n] += share * moved[n];
        }
        return {
          joint: names[joint.get(i, most)] ?? "",
          at: place(
            theirs,
            total ? point.map((n) => n / total) : transform(body.mesh, own),
          ),
        };
      });
      for (let i = 0; i + 2 < indices.count; i += 3)
        triangles.push([0, 1, 2].map((k) => vertices[indices.get(i + k)]));
    }
  }
  return triangles.length ? triangles : undefined;
}
/** Width plus depth of the trunk. */
function trunk(triangles) {
  const points = [...new Set(triangles.flat())].filter(({ joint }) =>
    joint.startsWith("Spine"),
  );
  if (points.length < 50) return undefined;
  // Leave out the last few points, so a strap or a tail does not set the size.
  const spread = (axis) => {
    const list = points.map(({ at: p }) => p[axis]).sort((a, b) => a - b);
    const cut = Math.floor(list.length * 0.02);
    return list[list.length - 1 - cut] - list[cut];
  };
  return spread(0) + spread(2);
}

/**
 * Room for the body. In a T-pose the trunk is one upright tube, each leg is
 * another, and the arms and yoke are one from wrist to wrist. Each is unrolled into a map of
 * how far the body reaches from the tube's middle, by place along it and
 * angle round it. Where that is further than the cloth, all cloth there moves
 * out by the same amount, so pockets and hems keep their layers.
 * Lengths are metres on an X Bot sized body: the depth of a map row, the gap
 * left under the cloth, and the most any cloth moves.
 */
const TURN = 64;
const STEP = 0.012;
const CLEAR = 0.01;
const MOST = 0.12;
const LENGTH = 200;
function room(triangles, theirs, joints) {
  // Every distance is in the units of an X Bot sized character.
  const metre = theirs.torso / X_BOT.torso;
  const spot = (name) =>
    place(theirs, at(joints.get(name))).map((n) => n / metre);
  const line = (points, along) => (n) => {
    const next = points.findIndex((p) => p[along] > n);
    if (next === 0) return points[0];
    if (next < 0) return points[points.length - 1];
    const a = points[next - 1];
    const b = points[next];
    const t = (n - a[along]) / (b[along] - a[along]);
    return a.map((v, k) => v + (b[k] - v) * t);
  };
  const reach = ["RightHand", "RightForeArm", "RightArm"].map(spot);
  const arms = line(
    [...reach, ...["LeftArm", "LeftForeArm", "LeftHand"].map(spot)],
    0,
  );
  const depth = (spot("Spine")[2] + spot("Spine2")[2]) / 2;
  const leg = (side) => ({
    along: 1,
    across: [0, 2],
    middle: line([side + "Foot", side + "Leg", side + "UpLeg"].map(spot), 1),
  });
  const tubes = {
    arms: { along: 0, across: [2, 1], middle: arms },
    trunk: { along: 1, across: [0, 2], middle: () => [0, 0, depth] },
    // The trunk again, for a top that falls over the thighs.
    over: { along: 1, across: [0, 2], middle: () => [0, 0, depth] },
    Left: leg("Left"),
    Right: leg("Right"),
  };
  const maps = () =>
    Object.fromEntries(
      Object.keys(tubes).map((name) => [name, new Float32Array(LENGTH * TURN)]),
    );
  const hip = spot("LeftUpLeg")[1];
  const polar = ({ along, across: [a, b], middle }, p) => {
    const centre = middle(p[along]);
    const x = p[a] - centre[a];
    const y = p[b] - centre[b];
    return {
      row: p[along] / STEP + LENGTH / 2,
      column: ((Math.atan2(y, x) / (2 * Math.PI) + 1) % 1) * TURN,
      radius: size([x, y]),
      out: [a, b, x, y],
    };
  };
  const cell = (row, column) =>
    Math.max(0, Math.min(LENGTH - 1, row)) * TURN + ((column + TURN) % TURN);
  const spreadMax = (map) =>
    map.map((_, i) => {
      const row = Math.floor(i / TURN);
      const column = i % TURN;
      let most = 0;
      for (const y of [-1, 0, 1])
        for (const x of [-1, 0, 1])
          most = Math.max(most, map[cell(row + y, column + x)]);
      return most;
    });
  const blur = (map) =>
    map.map((n, i) => {
      const row = Math.floor(i / TURN);
      const column = i % TURN;
      return (
        n / 2 +
        (map[cell(row - 1, column)] +
          map[cell(row + 1, column)] +
          map[cell(row, column - 1)] +
          map[cell(row, column + 1)]) /
          8
      );
    });
  const near = (tube, p) => {
    const { row, column, radius, out } = polar(tube, p);
    return { i: cell(Math.floor(row), Math.floor(column)), radius, out };
  };

  const body = maps();
  const add = (joint, p) => {
    const limb = /(Shoulder|Arm)$/.test(joint);
    const chest = /^(Spine\d?|Hips)$/.test(joint);
    const thigh = /(Up)?Leg$/.test(joint);
    // The top of the chest is under the yoke, which hangs from the arms' tube
    // too, and the seat is where the trunk's tube meets the legs'. Cloth
    // between two tubes has to clear the body both ways.
    for (const which of [
      (limb || (chest && p[1] > arms(p[0])[1])) && "arms",
      (chest || (thigh && p[1] > hip - 0.03)) && "trunk",
      (chest || thigh) && "over",
      (thigh || (chest && p[1] < hip + 0.03)) && (p[0] > 0 ? "Left" : "Right"),
    ]) {
      if (!which) continue;
      const { i, radius } = near(tubes[which], p);
      body[which][i] = Math.max(body[which][i], radius);
    }
  };
  for (const corners of triangles) {
    const [a, b, c] = corners.map(({ at: p }) => p.map((n) => n / metre));
    const long = Math.max(
      size(minus(a, b)),
      size(minus(b, c)),
      size(minus(c, a)),
    );
    const n = Math.min(40, Math.ceil(long / (STEP * 0.7)));
    for (let u = 0; u <= n; u++)
      for (let v = 0; u + v <= n; v++) {
        const share = [n - u - v, u, v].map((k) => k / (n || 1));
        const { joint } = corners[share.indexOf(Math.max(...share))];
        add(
          joint,
          [0, 1, 2].map(
            (k) => a[k] * share[0] + b[k] * share[1] + c[k] * share[2],
          ),
        );
      }
  }
  for (const which of Object.keys(tubes)) body[which] = spreadMax(body[which]);

  /** Cloth points, with the share of each that hangs from each tube, to how far each one moves. */
  return (cloth) => {
    const push = maps();
    for (const { point, shares } of cloth) {
      const p = place(theirs, point).map((n) => n / metre);
      for (const [which, share] of Object.entries(shares)) {
        const { i, radius } = near(tubes[which], p);
        if (share < 0.1 || !body[which][i]) continue;
        const short = body[which][i] + CLEAR - radius;
        push[which][i] = Math.max(push[which][i], Math.min(MOST, short));
      }
    }
    for (const which of Object.keys(tubes)) {
      for (let k = 0; k < 2; k++) push[which] = spreadMax(push[which]);
      for (let k = 0; k < 4; k++) push[which] = blur(push[which]);
    }
    const bilinear = (map, row, column) => {
      const y = Math.floor(row - 0.5);
      const x = Math.floor(column - 0.5);
      const v = row - 0.5 - y;
      const u = column - 0.5 - x;
      return (
        (map[cell(y, x)] * (1 - u) + map[cell(y, x + 1)] * u) * (1 - v) +
        (map[cell(y + 1, x)] * (1 - u) + map[cell(y + 1, x + 1)] * u) * v
      );
    };
    // Settle the field on the first garment level, then give it to them all.
    return ({ point, shares }) => {
      const p = place(theirs, point).map((n) => n / metre);
      const move = [0, 0, 0];
      for (const [which, share] of Object.entries(shares)) {
        const { row, column, radius, out } = polar(tubes[which], p);
        const far =
          (share * bilinear(push[which], row, column)) / (radius || 1);
        const [a, b, x, y] = out;
        move[a] += far * x;
        move[b] += far * y;
      }
      const { left, up, forward } = theirs;
      return [0, 1, 2].map(
        (k) =>
          metre * (move[0] * left[k] + move[1] * up[k] + move[2] * forward[k]),
      );
    };
  };
}

/**
 * Hang one garment on the character. Each joint carries its cloth across to
 * the character's joint of the same name and turns to face the same way,
 * whatever axes either file gives its bones. Lengths follow the character's
 * bones and widths follow its girth, so sleeves still meet at the elbow on a
 * stocky body.
 */
function hang(body, theirs, girth, clear, garment) {
  const { gltf } = garment;
  const [skin] = gltf.skins ?? [];
  if (gltf.asset.extras?.rig !== "mixamo" || !skin)
    throw Error('The garment has no skeleton. Render it with "rig": "mixamo".');
  // The file rests as the cloth settled, arms hanging. Its joints are square
  // to the world in the T-pose, so dropping their turns stands it in one.
  const world = worlds({
    nodes: gltf.nodes.map((node) => ({ ...node, rotation: undefined })),
  });
  const own = new Map(
    skin.joints.map((node) => [
      plain(gltf.nodes[node].name),
      { node, matrix: world[node] },
    ]),
  );
  const ours = stance(own, "garment");
  const { axes } = theirs;
  const longer = (bone) => theirs[bone] / X_BOT[bone];
  const turn = (name) => {
    const [along, tall] = /ForeArm|Hand/.test(name)
      ? [longer("lower"), girth]
      : /Arm/.test(name)
        ? [longer("upper"), girth]
        : /UpLeg/.test(name)
          ? [girth, longer("thigh")]
          : /Leg|Foot|Toe/.test(name)
            ? [girth, longer("shin")]
            : [girth, longer("torso")];
    const scale = [along, 0, 0, 0, 0, tall, 0, 0, 0, 0, girth, 0, 0, 0, 0, 1];
    return multiply(multiply(axes, scale), invert(ours.axes));
  };
  const inverse = inverseBinds(garment, skin);
  const joints = [];
  const binds = [];
  const stands = [];
  for (const [j, node] of skin.joints.entries()) {
    const name = plain(gltf.nodes[node].name);
    const target = body.get(name);
    if (!target) throw Error(`The character has no ${name} joint.`);
    const rest = multiply(own.get(name).matrix, inverse[j]);
    const [x, y, z] = at(own.get(name));
    const back = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1];
    const move = multiply(turn(name), back);
    for (const [k, n] of at(target).entries()) move[12 + k] += n;
    const stand = multiply(move, rest);
    joints.push(target.node);
    stands.push(stand);
    binds.push(...multiply(invert(target.matrix), stand));
  }
  const names = skin.joints.map((node) => plain(gltf.nodes[node].name));
  return {
    joints,
    binds,
    ...(clear ? fit(garment, stands, names, clear) : { moved: 0, worn: [] }),
  };
}

/** Moves the cloth clear of what is under it. Gives back the furthest any point went, and the cloth. */
function fit(garment, stands, names, clear) {
  const { gltf, bin } = garment;
  const meshes = gltf.meshes.map(
    ({ primitives: [{ attributes, indices }] }) => {
      const position = reader(garment, attributes.POSITION);
      const joint = reader(garment, attributes.JOINTS_0);
      const weight = reader(garment, attributes.WEIGHTS_0);
      const vertices = Array.from({ length: position.count }, (_, i) => {
        const matrix = new Array(16).fill(0);
        const shares = {};
        const [most] = [0, 1, 2, 3].sort(
          (a, b) => weight.get(i, b) - weight.get(i, a),
        );
        for (const k of [0, 1, 2, 3]) {
          const share = weight.get(i, k);
          if (!share) continue;
          const j = joint.get(i, k);
          for (let n = 0; n < 16; n++) matrix[n] += share * stands[j][n];
          const tube = /Shoulder|Arm|Hand/.test(names[j])
            ? "arms"
            : (/^(Left|Right)/.exec(names[j])?.[0] ?? "trunk");
          shares[tube] = (shares[tube] ?? 0) + share;
        }
        const own = [0, 1, 2].map((k) => position.get(i, k));
        return {
          own,
          matrix,
          shares,
          joint: names[joint.get(i, most)],
          point: transform(matrix, own),
        };
      });
      return {
        vertices,
        accessor: gltf.accessors[attributes.POSITION],
        indices: reader(garment, indices),
      };
    },
  );
  const all = meshes.flatMap(({ vertices }) => vertices);
  if (!all.some(({ shares }) => shares.Left || shares.Right))
    for (const { shares } of all) {
      if (shares.trunk) shares.over = shares.trunk;
      delete shares.trunk;
    }
  const finest = gltf.scenes[0].nodes.flatMap((n) => gltf.nodes[n].mesh ?? []);
  const move = clear(finest.flatMap((m) => meshes[m].vertices));
  let moved = 0;
  for (const { vertices, accessor } of meshes) {
    const start =
      (gltf.bufferViews[accessor.bufferView].byteOffset ?? 0) +
      (accessor.byteOffset ?? 0);
    accessor.min = [Infinity, Infinity, Infinity];
    accessor.max = [-Infinity, -Infinity, -Infinity];
    for (const [i, vertex] of vertices.entries()) {
      const way = move(vertex);
      moved = Math.max(moved, size(way));
      vertex.point = vertex.point.map((n, k) => n + way[k]);
      const back = [...vertex.matrix];
      back[12] = back[13] = back[14] = 0;
      const own = transform(invert(back), way);
      for (const k of [0, 1, 2]) {
        const n = Math.fround(vertex.own[k] + own[k]);
        bin.writeFloatLE(n, start + i * 12 + k * 4);
        accessor.min[k] = Math.min(accessor.min[k], n);
        accessor.max[k] = Math.max(accessor.max[k], n);
      }
    }
  }
  // Whatever is worn over this has to clear it too.
  const worn = finest.flatMap((m) => {
    const { vertices, indices } = meshes[m];
    return Array.from({ length: indices.count / 3 }, (_, t) =>
      [0, 1, 2].map((k) => vertices[indices.get(t * 3 + k)]),
    );
  });
  return { moved, worn };
}

/** Bytes in, bytes out. `girth` is how wide the garments were made, 1 being X Bot. */
export function dress(character, garments, ease = 1) {
  const base = open(character);
  const { gltf } = base;
  const skins = (gltf.skins ?? []).map((skin) => bound(base, skin));
  const [body] = skins
    .filter(Boolean)
    .map(({ joints }) => joints)
    .sort((a, b) => b.size - a.size);
  if (!body) throw Error("The character has no Mixamo skeleton.");
  const theirs = stance(body, "character");
  const triangles = surface(base, skins, theirs, body);
  const measured = triangles && trunk(triangles);
  let moved = 0;
  const girth =
    ease *
    (measured
      ? measured / X_BOT.girth
      : (theirs.across + theirs.torso) / (X_BOT.across + X_BOT.torso));
  const chunks = [base.bin];
  let length = aligned(base.bin.length);
  const lists = [
    "accessors",
    "bufferViews",
    "images",
    "samplers",
    "textures",
    "materials",
    "meshes",
    "nodes",
    "skins",
  ];
  for (const list of lists) gltf[list] ??= [];
  let under = triangles;
  for (const file of garments) {
    const garment = open(file);
    const clear = under && room(under, theirs, body);
    const {
      joints,
      binds,
      moved: far,
      worn,
    } = hang(body, theirs, girth, clear, garment);
    moved = Math.max(moved, far);
    // A new list: spreading a big one into push() overflows the stack.
    under = under?.concat(
      worn.map((corners) =>
        corners.map(({ joint, point }) => ({
          joint,
          at: place(theirs, point),
        })),
      ),
    );
    const from = Object.fromEntries(lists.map((l) => [l, gltf[l].length]));
    const g = garment.gltf;
    const texture = (t) => t && { ...t, index: t.index + from.textures };
    gltf.bufferViews.push(
      ...g.bufferViews.map((v) => ({
        ...v,
        byteOffset: (v.byteOffset ?? 0) + length,
      })),
      {
        buffer: 0,
        byteOffset: length + aligned(garment.bin.length),
        byteLength: binds.length * 4,
      },
    );
    chunks.push(garment.bin, Buffer.from(Float32Array.from(binds).buffer));
    length += aligned(garment.bin.length) + binds.length * 4;
    gltf.accessors.push(
      ...g.accessors.map((a) => ({
        ...a,
        bufferView: a.bufferView + from.bufferViews,
      })),
      {
        bufferView: gltf.bufferViews.length - 1,
        componentType: 5126,
        count: joints.length,
        type: "MAT4",
      },
    );
    gltf.images.push(
      ...g.images.map((i) => ({
        ...i,
        bufferView: i.bufferView + from.bufferViews,
      })),
    );
    gltf.samplers.push(...g.samplers);
    gltf.textures.push(
      ...g.textures.map((t) => ({
        source: t.source + from.images,
        sampler: t.sampler + from.samplers,
      })),
    );
    gltf.materials.push(
      ...g.materials.map((m) => ({
        ...m,
        normalTexture: texture(m.normalTexture),
        occlusionTexture: texture(m.occlusionTexture),
        pbrMetallicRoughness: {
          ...m.pbrMetallicRoughness,
          baseColorTexture: texture(m.pbrMetallicRoughness.baseColorTexture),
          metallicRoughnessTexture: texture(
            m.pbrMetallicRoughness.metallicRoughnessTexture,
          ),
        },
      })),
    );
    gltf.meshes.push(
      ...g.meshes.map((m) => ({
        ...m,
        primitives: m.primitives.map((p) => ({
          ...p,
          material: p.material + from.materials,
          indices: p.indices + from.accessors,
          attributes: Object.fromEntries(
            Object.entries(p.attributes).map(([k, n]) => [
              k,
              n + from.accessors,
            ]),
          ),
        })),
      })),
    );
    gltf.skins.push({ joints, inverseBindMatrices: gltf.accessors.length - 1 });
    // The garment's own skeleton stays behind. Only its cloth comes along.
    const cloth = g.nodes.flatMap((n, i) => (n.mesh === undefined ? [] : [i]));
    const added = new Map(cloth.map((n, k) => [n, from.nodes + k]));
    for (const n of cloth) {
      const node = g.nodes[n];
      const ids = node.extensions?.MSFT_lod?.ids;
      gltf.nodes.push({
        name: node.name ?? g.meshes[node.mesh].name,
        mesh: node.mesh + from.meshes,
        skin: from.skins,
        ...(ids && {
          extensions: { MSFT_lod: { ids: ids.map((id) => added.get(id)) } },
        }),
      });
      if (g.scenes[0].nodes.includes(n))
        gltf.scenes[gltf.scene ?? 0].nodes.push(added.get(n));
    }
    if (g.extensionsUsed)
      gltf.extensionsUsed = [
        ...new Set([...(gltf.extensionsUsed ?? []), ...g.extensionsUsed]),
      ];
  }
  gltf.buffers = [{ byteLength: length }];
  // An empty list is not valid glTF.
  for (const list of lists) if (!gltf[list].length) delete gltf[list];
  const json = Buffer.from(JSON.stringify(gltf));
  const start = 28 + aligned(json.length);
  const out = Buffer.alloc(start + length);
  out.writeUInt32LE(0x46546c67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(aligned(json.length), 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  out.fill(32, 20, start - 8);
  json.copy(out, 20);
  out.writeUInt32LE(length, start - 8);
  out.writeUInt32LE(0x004e4942, start - 4);
  let offset = start;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += aligned(chunk.length);
  }
  return { bytes: out, girth, moved };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { values, positionals: files } = parseArgs({
    allowPositionals: true,
    options: { ease: { type: "string", default: "1" } },
  });
  const ease = Number(values.ease);
  if (files.length < 3 || !(ease > 0)) {
    console.error(
      "Usage: node dress.mjs character.glb garment.glb [garment.glb ...] dressed.glb [--ease 1]",
    );
    process.exit(1);
  }
  const out = files.pop();
  try {
    const [character, ...garments] = await Promise.all(
      files.map((f) => readFile(f)),
    );
    const { bytes, girth, moved } = dress(character, garments, ease);
    await writeFile(out, bytes);
    console.log(
      `${out}: ${(bytes.length / 1e6).toFixed(1)} MB, girth ${girth.toFixed(2)} of X Bot, cloth moved clear of the body by up to ${(moved * 100).toFixed(1)} cm`,
    );
  } catch (problem) {
    console.error(problem.message);
    process.exit(1);
  }
}
