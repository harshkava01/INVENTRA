<?php
require_once __DIR__ . '/../includes/bootstrap.php';
require_once __DIR__ . '/../includes/Crud.php';

$columns = ['name','email','phone','segment','status','address','city',
            'total_orders','total_spend','last_order_date','image','notes'];

(new Crud($pdo, 'customers', $columns, 'Customers'))->handleRequest();
