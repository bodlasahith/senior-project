const assert = require('node:assert/strict');
const { test } = require('node:test');

const { patchPodfile } = require('./withPodsMinDeploymentTarget');

const podfile = `target 'App' do
  post_install do |installer|
    react_native_post_install(installer)
  end
end
`;

test('inserts the deployment-target bump at the start of post_install', () => {
  const out = patchPodfile(podfile, '15.0');
  assert.match(out, /post_install do \|installer\|\n\s+# withPodsMinDeploymentTarget/);
  assert.match(out, /Gem::Version.new\('15.0'\)/);
  assert.match(out, /react_native_post_install\(installer\)/);
});

test('is idempotent', () => {
  const once = patchPodfile(podfile, '15.0');
  assert.equal(patchPodfile(once, '15.0'), once);
});

test('fails loudly when the hook is missing', () => {
  assert.throws(() => patchPodfile("target 'App' do\nend\n", '15.0'), /post_install hook not found/);
});
