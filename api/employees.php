<?php
require_once __DIR__ . '/../includes/bootstrap.php';
require_once __DIR__ . '/../includes/Crud.php';

$columns = ['employee_code','name','email','phone','department','designation',
            'store_id','join_date','salary','address','city','status','image','notes'];

(new Crud($pdo, 'employees', $columns, 'Employees'))->handleRequest();
