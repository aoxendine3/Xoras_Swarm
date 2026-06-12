<?php
/**
 * Plugin Name: Orchestrator Dashboard
 * Description: Embeds the Next.js AI Orchestrator dashboard inside WordPress admin with a calm, glassmorphism UI.
 * Version: 0.1.0
 * Author: Maxx (AI Assistant)
 * License: MIT
 */

if (!defined('ABSPATH')) {
    exit; // Exit if accessed directly.
}

// Enqueue admin styles.
function orchestrator_dashboard_admin_assets() {
    wp_enqueue_style(
        'orchestrator-dashboard-admin',
        plugin_dir_url(__FILE__) . 'admin.css',
        array(),
        '0.1.0'
    );
}
add_action('admin_enqueue_scripts', 'orchestrator_dashboard_admin_assets');

// Add admin menu.
function orchestrator_dashboard_menu() {
    add_submenu_page(
        'tools.php',
        'Orchestrator Dashboard',
        'Orchestrator Dashboard',
        'manage_options',
        'orchestrator-dashboard',
        'orchestrator_dashboard_page'
    );
}
add_action('admin_menu', 'orchestrator_dashboard_menu');

// Render admin page.
function orchestrator_dashboard_page() {
    // Determine the URL of the dashboard.
    // Option A: use local dev server.
    $dashboard_url = defined('ORCH_DASHBOARD_URL') ? ORCH_DASHBOARD_URL : plugin_dir_url(__FILE__) . 'assets/index.html';
    ?>
    <div class="wrap orchestrator-dashboard-wrapper">
        <h1>AI Orchestrator Dashboard</h1>
        <iframe src="<?php echo esc_url($dashboard_url); ?>" class="orchestrator-dashboard-iframe" sandbox="allow-scripts allow-same-origin allow-forms"></iframe>
    </div>
    <?php
}
?>
