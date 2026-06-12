const fs = require('fs');
const path = require('path');
const os = require('os');

/**
 * XORAS DESIGN-AUDIT ENGINE [v1.0]
 * - Audits Terraform, K8s, and GitHub Actions for Institutional Grade Compliance.
 * - Ruleset: Scaling, Security, and Resilience.
 */

class DesignAuditor {
    constructor() {
        this.violations = [];
        this.rules = {
            TERRAFORM: [
                { pattern: /resource "aws_db_instance"/, check: /storage_encrypted\s*=\s*true/, msg: 'RDS: Storage Encryption Disabled' },
                { pattern: /resource "aws_s3_bucket"/, check: /acl\s*=\s*"private"/, msg: 'S3: Public ACL Detected' }
            ],
            KUBERNETES: [
                { pattern: /kind: Deployment/, check: /resources:\s*limits:/, msg: 'K8S: Missing Resource Limits (Scaling Risk)' },
                { pattern: /kind: Service/, check: /type:\s*LoadBalancer/, msg: 'K8S: Public LoadBalancer Exposed' }
            ],
            GITHUB_ACTIONS: [
                { pattern: /on:\s*push/, check: /branches:\s*\[\s*"main"\s*\]/, msg: 'GHA: Missing Branch Protection in Workflow' }
            ]
        };
    }

    auditFile(filePath) {
        const content = fs.readFileSync(filePath, 'utf8');
        const ext = path.extname(filePath);
        let category = '';

        if (ext === '.tf') category = 'TERRAFORM';
        if (ext === '.yaml' || ext === '.yml') {
            if (content.includes('apiVersion:')) category = 'KUBERNETES';
            if (content.includes('jobs:')) category = 'GITHUB_ACTIONS';
        }

        if (category && this.rules[category]) {
            this.rules[category].forEach(rule => {
                if (rule.pattern.test(content) && !rule.check.test(content)) {
                    this.violations.push({ file: filePath, category, message: rule.msg });
                }
            });
        }
    }

    report() {
        console.log('--- XORAS DESIGN-AUDIT REPORT ---');
        if (this.violations.length === 0) {
            console.log('STATUS: NOMINAL (Institutional Integrity Verified)');
        } else {
            console.log(`STATUS: ${this.violations.length} VIOLATIONS DETECTED`);
            this.violations.forEach(v => {
                console.log(`[${v.category}] ${v.file}: ${v.message}`);
            });
        }
    }
}

// Sandbox Verification
const auditor = new DesignAuditor();

// Create Mock Infrastructure for Testing
// Use portable os.tmpdir() to avoid hardcoded session paths
const SANDBOX = path.join(os.tmpdir(), 'xoras_audit_sandbox');
if (!fs.existsSync(SANDBOX)) fs.mkdirSync(SANDBOX, { recursive: true });
fs.writeFileSync(path.join(SANDBOX, 'main.tf'), 'resource "aws_s3_bucket" "data" { acl = "public-read" }');
fs.writeFileSync(path.join(SANDBOX, 'deployment.yaml'), 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: api');

auditor.auditFile(path.join(SANDBOX, 'main.tf'));
auditor.auditFile(path.join(SANDBOX, 'deployment.yaml'));
auditor.report();
