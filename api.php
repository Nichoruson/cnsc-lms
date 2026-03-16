<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$config = require __DIR__ . '/config.php';
$db = $config['db'];

function respond(int $status, array $payload): void {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

try {
    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=%s',
        $db['host'],
        (int)$db['port'],
        $db['name'],
        $db['charset']
    );
    $pdo = new PDO($dsn, $db['user'], $db['pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
} catch (Throwable $e) {
    respond(500, [
        'ok' => false,
        'error' => 'DB connection failed. Check backend/config.php',
        'details' => $e->getMessage(),
    ]);
}

$action = (string)($_GET['action'] ?? 'bootstrap');

try {
    if ($action === 'login') {
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
            respond(405, ['ok' => false, 'error' => 'POST required']);
        }

        $raw = file_get_contents('php://input');
        $body = json_decode($raw ?: '', true);
        if (!is_array($body)) {
            respond(400, ['ok' => false, 'error' => 'Invalid JSON body']);
        }

        $role = (string)($body['role'] ?? '');
        $username = trim((string)($body['username'] ?? ''));
        $password = (string)($body['password'] ?? '');

        if (!in_array($role, ['student', 'instructor'], true) || $username === '' || $password === '') {
            respond(400, ['ok' => false, 'error' => 'role, username, password are required']);
        }

        $passHash = hash('sha256', $password);

        if ($role === 'student') {
            $stmt = $pdo->prepare(
                "SELECT student_id AS id, student_no AS username, first_name, last_name, department_id
                 FROM students
                 WHERE status='active'
                 AND student_no = ?
                 AND password_sha256 = ?
                 LIMIT 1"
            );
        } else {
            $stmt = $pdo->prepare(
                "SELECT instructor_id AS id, employee_no AS username, first_name, last_name, department_id
                 FROM instructors
                 WHERE status='active'
                 AND employee_no = ?
                 AND password_sha256 = ?
                 LIMIT 1"
            );
        }

        $stmt->execute([$username, $passHash]);
        $user = $stmt->fetch();
        if (!$user) {
            respond(401, ['ok' => false, 'error' => 'Invalid credentials']);
        }

        respond(200, [
            'ok' => true,
            'data' => [
                'user' => [
                    'role' => $role,
                    'id' => (int)$user['id'],
                    'username' => (string)$user['username'],
                    'first_name' => (string)$user['first_name'],
                    'last_name' => (string)$user['last_name'],
                    'department_id' => (int)$user['department_id'],
                ],
            ],
        ]);
    }

    if ($action === 'bootstrap') {
        $departments = $pdo->query(
            "SELECT department_id, code, name
             FROM departments
             WHERE status='active'
             ORDER BY name"
        )->fetchAll();

        $students = $pdo->query(
            "SELECT s.student_id, s.student_no, s.first_name, s.last_name, s.department_id
             FROM students s
             WHERE s.status='active'
             ORDER BY s.last_name, s.first_name"
        )->fetchAll();

        $instructors = $pdo->query(
            "SELECT i.instructor_id, i.employee_no, i.first_name, i.last_name, i.department_id
             FROM instructors i
             WHERE i.status='active'
             ORDER BY i.last_name, i.first_name"
        )->fetchAll();

        respond(200, [
            'ok' => true,
            'data' => [
                'departments' => $departments,
                'students' => $students,
                'instructors' => $instructors,
            ],
        ]);
    }

    if ($action === 'courses') {
        $role = (string)($_GET['role'] ?? '');
        $userId = (int)($_GET['userId'] ?? 0);

        if (!in_array($role, ['student', 'instructor'], true) || $userId <= 0) {
            respond(400, ['ok' => false, 'error' => 'role and userId are required']);
        }

        if ($role === 'student') {
            $stmt = $pdo->prepare(
                "SELECT c.course_id, c.course_code, c.title
                 FROM enrollments e
                 JOIN courses c ON c.course_id = e.course_id
                 WHERE e.student_id = ?
                 AND c.status='active'
                 ORDER BY c.course_code"
            );
            $stmt->execute([$userId]);
            $courses = $stmt->fetchAll();
        } else {
            $stmt = $pdo->prepare(
                "SELECT c.course_id, c.course_code, c.title
                 FROM course_instructors ci
                 JOIN courses c ON c.course_id = ci.course_id
                 WHERE ci.instructor_id = ?
                 AND c.status='active'
                 ORDER BY c.course_code"
            );
            $stmt->execute([$userId]);
            $courses = $stmt->fetchAll();
        }

        respond(200, ['ok' => true, 'data' => ['courses' => $courses]]);
    }

    respond(404, ['ok' => false, 'error' => 'Unknown action']);
} catch (Throwable $e) {
    respond(500, ['ok' => false, 'error' => 'Server error', 'details' => $e->getMessage()]);
}

