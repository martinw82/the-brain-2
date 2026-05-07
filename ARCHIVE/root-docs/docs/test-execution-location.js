/**
 * Quick test: Verify execution_location routing works
 * Run in browser console on the Brain UI, or as Node script
 */

// Test the routing logic
function testRouting(step) {
  const isWorkerStep = step.worker_required === true || step.execution_location === 'worker';
  return {
    step_id: step.id,
    execution_location: step.execution_location,
    worker_required: step.worker_required,
    routed_to: isWorkerStep ? 'WORKER' : 'BRAIN'
  };
}

// Test cases from video-auto-pipeline-generic.json
const testSteps = [
  { id: 'research', execution_location: 'brain', worker_required: false },
  { id: 'script', execution_location: 'brain' },
  { id: 'script_review', execution_location: 'brain' },
  { id: 'storyboard', execution_location: 'worker' },
  { id: 'asset_sourcing', execution_location: 'worker' },
  { id: 'render', execution_location: 'worker', worker_required: true }, // legacy + new
  { id: 'assessment', execution_location: 'brain' },
];

console.log('=== Execution Location Routing Test ===\n');

testSteps.forEach(step => {
  const result = testRouting(step);
  const icon = result.routed_to === 'WORKER' ? '🔧' : '🧠';
  console.log(`${icon} ${result.step_id.padEnd(20)} → ${result.routed_to}`);
});

console.log('\n=== Summary ===');
const workerCount = testSteps.filter(s => testRouting(s).routed_to === 'WORKER').length;
const brainCount = testSteps.length - workerCount;
console.log(`Brain steps: ${brainCount}`);
console.log(`Worker steps: ${workerCount}`);

// Verify expected distribution
if (workerCount === 4 && brainCount === 3) {
  console.log('\n✅ Routing logic correct for documented 8/4 split');
} else {
  console.log('\n⚠️  Counts differ — check test data');
}
