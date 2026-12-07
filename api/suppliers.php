<?php
require_once __DIR__ . '/../includes/bootstrap.php';
require_once __DIR__ . '/../includes/Crud.php';

$columns = ['name','contact_person','category','gst_number','email','phone',
            'address','city','payment_terms','status','total_orders','total_spend','image','notes'];

(new Crud($pdo, 'suppliers', $columns, 'Suppliers'))->handleRequest();
