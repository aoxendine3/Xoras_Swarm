terraform {
  required_providers {
    hcp = {
      source  = "hashicorp/hcp"
      version = "~> 0.82.0"
    }
  }
}

provider "hcp" {
  # Configuration via environment variables:
  # HCP_CLIENT_ID
  # HCP_CLIENT_SECRET
}

# Data Source: Reference the existing institutional project
data "hcp_project" "xoras" {
  project = "a42d0e75-c063-48ba-9041-27bfb40cc2e5" # Accurate Project ID from your portal URL
}

# DECLARATION: Institutional Vault Cluster
# Purpose: High-integrity secret management and capability gating.
resource "hcp_vault_cluster" "xoras_vault" {
  cluster_id = "xoras-institutional-vault"
  hvn_id     = hcp_hvn.xoras_hvn.hvn_id
  tier       = "dev" # Standardized from 'development' as per provider schema
  project_id = data.hcp_project.xoras.resource_id
}

resource "hcp_hvn" "xoras_hvn" {
  hvn_id         = "xoras-hvn"
  cloud_provider = "aws"
  region         = "us-east-1"
  cidr_block     = "172.25.16.0/20"
  project_id     = data.hcp_project.xoras.resource_id
}

output "project_name" {
  value = data.hcp_project.xoras.name
}

output "vault_public_endpoint" {
  value = hcp_vault_cluster.xoras_vault.vault_public_endpoint_url
}
