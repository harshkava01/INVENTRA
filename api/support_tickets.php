<?php
require_once __DIR__ . '/../includes/bootstrap.php';

$data = input();
$action = $data['action'] ?? ($_GET['action'] ?? 'list');

switch ($action) {
    case 'list':
        $stmt = $pdo->query("SELECT * FROM support_tickets ORDER BY created_at DESC");
        json_response(['success' => true, 'data' => $stmt->fetchAll()]);
        break;

    case 'create':
        $subject = trim($data['subject'] ?? '');
        $message = trim($data['message'] ?? '');
        if ($subject === '' || $message === '') {
            json_response(['success' => false, 'error' => 'Subject and message are required'], 400);
        }

        $stmt = $pdo->prepare(
            "INSERT INTO support_tickets (subject, category, priority, status, message)
             VALUES (:subject, :category, :priority, 'open', :message)"
        );
        $stmt->execute([
            ':subject'  => $subject,
            ':category' => $data['category'] ?? 'General',
            ':priority' => $data['priority'] ?? 'medium',
            ':message'  => $message,
        ]);

        $newId = (int) $pdo->lastInsertId();
        $ticketCode = 'TKT-' . (1000 + $newId);
        $pdo->prepare("UPDATE support_tickets SET ticket_code = :code WHERE id = :id")
            ->execute([':code' => $ticketCode, ':id' => $newId]);

        log_action($pdo, "Created ticket $ticketCode", 'Support');

        $row = $pdo->prepare("SELECT * FROM support_tickets WHERE id = :id");
        $row->execute([':id' => $newId]);
        json_response(['success' => true, 'data' => $row->fetch()]);
        break;

    case 'update':
        $id = (int) ($data['id'] ?? 0);
        if (!$id) json_response(['success' => false, 'error' => 'Missing id'], 400);

        $stmt = $pdo->prepare("UPDATE support_tickets SET status = :status WHERE id = :id");
        $stmt->execute([':status' => $data['status'] ?? 'open', ':id' => $id]);

        log_action($pdo, "Updated ticket #$id", 'Support');
        json_response(['success' => true]);
        break;

    case 'delete':
        $id = (int) ($data['id'] ?? 0);
        if (!$id) json_response(['success' => false, 'error' => 'Missing id'], 400);

        $pdo->prepare("DELETE FROM support_tickets WHERE id = :id")->execute([':id' => $id]);
        log_action($pdo, "Deleted ticket #$id", 'Support');
        json_response(['success' => true]);
        break;

    default:
        json_response(['success' => false, 'error' => 'Unknown action'], 400);
}