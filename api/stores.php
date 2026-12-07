<?php
require_once __DIR__ . '/../includes/bootstrap.php';
require_once __DIR__ . '/../includes/Crud.php';

$columns = ['store_code','name','type','status','manager','employee_count',
            'phone','email','address','city','opening_date','revenue','image','notes'];

(new Crud($pdo, 'stores', $columns, 'Stores'))->handleRequest();