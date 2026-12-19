import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const expectedReviewerTeamIds = new Set(['3534647', '16408344']);
const environmentName = 'npm-publish';
const requiredTagPattern = 'v*';

const fail = (message) => {
  throw new Error(`Protected npm publication environment check failed: ${message}`);
};

/**
 * @typedef {{ ok: boolean, status: number, json: () => Promise<Record<string, any>> }} GitHubApiResponse
 * @typedef {(url: string, init: { headers: Record<string, string> }) => Promise<GitHubApiResponse>} GitHubApiFetch
 */

/** @param {{ repository?: string, token?: string, apiUrl?: string, fetchImpl?: GitHubApiFetch }} options */
export async function verifyPublishEnvironment({ repository, token, apiUrl, fetchImpl = fetch }) {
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
  for (const teamId of expectedReviewerTeamIds) {
    if (!configuredTeams.has(teamId)) fail(`required reviewer team ${teamId} is missing`);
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

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await verifyPublishEnvironment({
    repository: process.env.GITHUB_REPOSITORY,
    token: process.env.GITHUB_TOKEN,
    apiUrl: process.env.GITHUB_API_URL
  });
  console.log('Protected npm publication environment verified.');
}
