/**
 * Deploy Command
 * Deploys OSSA agent to specified platform(s)
 */

import chalk from 'chalk';
import { Command } from 'commander';
import { container } from '../../di-container.js';
import { ManifestRepository } from '../../repositories/manifest.repository.js';
import { KAgentRuntimeAdapter } from '../../sdks/kagent/runtime-adapter.js';
import { DockerDeploymentDriver } from '../../deploy/docker-driver.js';
import { KubernetesDeploymentDriver } from '../../deploy/k8s-driver.js';
import { getDeployDefaults } from '../../config/defaults.js';

export const deployCommand = new Command('deploy')
  .description('Deploy OSSA agent to specified platform(s)')
  .argument('<manifest>', 'Path to OSSA agent manifest')
  .option(
    '-p, --platform <platform>',
    'Target platform (kagent, docker, kubernetes)',
    getDeployDefaults().defaultPlatform
  )
  .option('--all', 'Deploy to all configured platforms', false)
  .option(
    '--namespace <namespace>',
    'Kubernetes namespace (for kagent/kubernetes)',
    getDeployDefaults().defaultNamespace
  )
  .option(
    '--replicas <number>',
    'Number of replicas (for kagent/kubernetes)',
    String(getDeployDefaults().defaultReplicas)
  )
  .action(
    async (
      manifestPath: string,
      options: {
        platform: string;
        all: boolean;
        namespace: string;
        replicas: string;
      }
    ) => {
      console.error(`DEPRECATED_COMMAND
old=ossa deploy
replacement=agent-buildkit package/export
proxy_allowed=false
reason=OSSA does not deploy artifacts`);
      process.exit(2);

      try {
        console.log(chalk.blue(`Deploying agent: ${manifestPath}`));
        console.log(
          chalk.blue(`Platform: ${options.all ? 'all' : options.platform}\n`)
        );

        // Load manifest
        const manifestRepo = container.get(ManifestRepository);
        const manifest = await manifestRepo.load(manifestPath);

        const platforms = options.all
          ? ['kagent', 'docker', 'kubernetes']
          : [options.platform];

        for (const platform of platforms) {
          console.log(chalk.blue(`\nDeploying to ${platform}...`));
          try {
            await deployToPlatform(manifest, platform, {
              namespace: options.namespace,
              replicas: parseInt(options.replicas, 10),
            });
            console.log(chalk.green(`✓ ${platform} deployment successful`));
          } catch (error) {
            console.error(
              chalk.red(
                `✗ ${platform} deployment failed: ${error instanceof Error ? error.message : String(error)}`
              )
            );
          }
        }
      } catch (error) {
        console.error(
          chalk.red(
            `Deployment failed: ${error instanceof Error ? error.message : String(error)}`
          )
        );
        process.exit(1);
      }
    }
  );

async function deployToPlatform(
  manifest: { metadata?: { name?: string } },
  platform: string,
  options: { namespace: string; replicas: number }
): Promise<void> {
  switch (platform) {
    case 'kagent': {
      const adapter = new KAgentRuntimeAdapter();
      await adapter.deploy(manifest as any, {
        namespace: options.namespace,
        replicas: options.replicas,
      });
      break;
    }

    case 'docker': {
      const dockerDriver = new DockerDeploymentDriver();
      await dockerDriver.deploy(
        manifest as any,
        {
          target: 'docker',
          environment: 'default',
          namespace: options.namespace,
          replicas: Number(options.replicas) || 1,
        } as any
      );
      break;
    }

    case 'kubernetes': {
      const k8sDriver = new KubernetesDeploymentDriver();
      await k8sDriver.deploy(
        manifest as any,
        {
          target: 'kubernetes',
          environment: 'default',
          namespace: options.namespace,
          replicas: Number(options.replicas) || 1,
        } as any
      );
      break;
    }

    default:
      throw new Error(`Unsupported platform: ${platform}`);
  }
}
