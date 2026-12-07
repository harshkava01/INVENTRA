<?php
require_once __DIR__ . '/../includes/bootstrap.php';
require_once __DIR__ . '/../includes/Crud.php';

$columns = ['employee_id', 'employee_name', 'employee_code', 'date', 'check_in', 'check_out', 'status', 'notes'];

(new Crud($pdo, 'attendance', $columns, 'Attendance'))->handleRequest();