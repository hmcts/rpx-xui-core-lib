import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const expectedReviewerTeamIds = new Set(['3534647', '16408344']);
const firstAlphaApprovalEnvironments = [
  { name: 'core-alpha-approval', teamId: '3534647' },
  { name: 'security-alpha-approval', teamId: '3328044' },
  { name: 'translation-alpha-approval', teamId: '16408344' }
];
const requiredTagPattern = 'v*';

const fail = (message) => {
  throw new Error(`Protected npm publication environment check failed: ${message}`);
};

/**
 * @typedef {{ ok: boolean, status: number, json: () => Promise<Record<string, any>> }} GitHubApiResponse
 * @typedef {(url: string, init: { headers: Record<string, string> }) => Promise<GitHubApiResponse>} GitHubApiFetch
 */

/** @param {{ repository?: string, token?: string, apiUrl?: string, fetchImpl?: GitHubApiFetch, environmentName?: string, reviewerTeamIds?: Set<string>, exactReviewers?: boolean }} options */
export async function verifyPublishEnvironment({ repository, token, apiUrl, fetchImpl = fetch,
  environmentName = 'npm-publish', reviewerTeamIds = expectedReviewerTeamIds, exactReviewers = false }) {
  if (!repository || !/^[^/]+\/[^/]+$/.test(repository)) fail('GITHUB_REPOSITORY is missing or malformed');
  if (!token) fail('GITHUB_TOKEN is missing');
  if (!apiUrl) fail('GITHUB_API_URL is missing');

  const endpoint = `${apiUrl.replace(/\/$/, '')}/repos/${repository}/environments/${environmentName}`;
  const request = async (url) => {
    const response = await fetchImpl(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28'
      }
    });
    if (!response.ok) fail(`GitHub API returned HTTP ${response.status}`);
    return response.json();
  };

  const environment = await request(endpoint);
  if (environment.name !== environmentName) fail(`expected environment ${environmentName}`);
  if (environment.can_admins_bypass !== false) {
    fail('administrator bypass is enabled or could not be verified');
  }

  const reviewerRule = environment.protection_rules?.find((rule) => rule.type === 'required_reviewers');
  if (reviewerRule?.prevent_self_review !== true) {
    fail('required reviewer protection with self-review disabled is missing');
  }

  const configuredTeams = new Set((reviewerRule.reviewers ?? [])
    .filter((entry) => entry.type === 'Team')
    .map((entry) => String(entry.reviewer?.id)));
  for (const teamId of reviewerTeamIds) {
    if (!configuredTeams.has(teamId)) fail(`required reviewer team ${teamId} is missing`);
  }
  if (exactReviewers && ((reviewerRule.reviewers ?? []).length !== 1 || configuredTeams.size !== 1)) {
    fail(`${environmentName} must have exactly one owner-team reviewer rule`);
  }

  const policy = environment.deployment_branch_policy;
  if (policy?.custom_branch_policies !== true || policy.protected_branches !== false) {
    fail('custom tag policy is not enabled');
  }

  const policies = await request(`${endpoint}/deployment-branch-policies`);
  const matchingPolicies = (policies.branch_policies ?? [])
    .filter((branchPolicy) => branchPolicy.name === requiredTagPattern && branchPolicy.type === 'tag');
  if (matchingPolicies.length !== 1 || (policies.branch_policies ?? []).length !== 1) {
    fail(`expected exactly one ${requiredTagPattern} tag policy`);
  }

  return { environment: environmentName, configuredTeamsVerified: true, administratorBypassDisabled: true, tagPolicy: requiredTagPattern };
}

/** @param {{ repository?: string, token?: string, apiUrl?: string, fetchImpl?: GitHubApiFetch }} options */
export async function verifyFirstAlphaApprovalEnvironments(options) {
  const verified = [];
  for (const { name, teamId } of firstAlphaApprovalEnvironments) {
    verified.push(await verifyPublishEnvironment({ ...options, environmentName: name,
      reviewerTeamIds: new Set([teamId]), exactReviewers: true }));
  }
  return verified;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const options = {
    repository: process.env.GITHUB_REPOSITORY,
    token: process.env.GITHUB_TOKEN,
    apiUrl: process.env.GITHUB_API_URL
  };
  if (process.argv.length === 3 && process.argv[2] === '--first-alpha') {
    await verifyFirstAlphaApprovalEnvironments(options);
    console.log('All three protected first-alpha approval environments verified.');
  } else {
    if (process.argv.length !== 2) fail('unexpected command-line arguments');
    await verifyPublishEnvironment(options);
    console.log('Protected npm publication environment verified.');
  }
}
