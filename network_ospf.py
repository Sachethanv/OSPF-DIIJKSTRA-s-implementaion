import asyncio
import websockets
import json
import subprocess
import re
import socket
import random

async def get_local_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1))
        IP = s.getsockname()[0]
    except Exception:
        IP = '127.0.0.1'
    finally:
        s.close()
    return IP

def get_arp_devices():
    devices = []
    try:
        output = subprocess.check_output(['arp', '-a'], text=True)
        for line in output.split('\n'):
            match = re.search(r'([0-9]+\.[0-9]+\.[0-9]+\.[0-9]+)', line)
            if match:
                ip = match.group(1)
                # Filter out obvious non-device IPs like broadcast
                if not ip.endswith('.255') and not ip.startswith('224.') and not ip.startswith('239.') and ip != '127.0.0.1':
                    devices.append(ip)
    except Exception:
        pass
    return list(set(devices))

def measure_ping(ip):
    try:
        # Ping the device to get latency in ms
        output = subprocess.check_output(['ping', '-n', '1', '-w', '1000', ip], text=True)
        match = re.search(r'time[=<]([0-9]+)ms', output)
        if match:
            return int(match.group(1))
        # Sometimes windows ping says 'time<1ms'
        match_less = re.search(r'time<([0-9]+)ms', output)
        if match_less:
            return 1
    except subprocess.CalledProcessError:
        pass
    return 999 

async def network_scanner(websocket):
    print("Frontend connected! Starting OSPF Auto-Discovery...")
    local_ip = await get_local_ip()
    
    await websocket.send(json.dumps({
        "type": "ADD_NODE",
        "payload": { "id": "HUB", "label": f"HUB ({local_ip})" }
    }))
    
    known_devices = set()
    mesh_edges = {}

    while True:
        devices = get_arp_devices()
        
        # Limit to first 6 devices to avoid cluttering the visualizer
        devices = devices[:6]
        
        for ip in devices:
            if ip == local_ip: continue
            
            if ip not in known_devices:
                known_devices.add(ip)
                await websocket.send(json.dumps({
                    "type": "ADD_NODE",
                    "payload": { "id": ip, "label": f"Device {ip}" }
                }))
                
                # Create fake mesh links to other known devices to simulate a full OSPF network
                for other_ip in known_devices:
                    if other_ip != ip:
                        edge_id = tuple(sorted([ip, other_ip]))
                        mesh_edges[edge_id] = random.randint(10, 50) # random latency between devices

            # Measure real latency from HUB to Device
            latency = measure_ping(ip)
            if latency < 999:
                await websocket.send(json.dumps({
                    "type": "UPDATE_EDGE",
                    "payload": { "source": "HUB", "target": ip, "weight": latency }
                }))
                
        # Update mesh links occasionally to simulate network fluctuation
        for edge, weight in mesh_edges.items():
            variation = random.choice([-3, -1, 0, 1, 3])
            new_weight = max(1, weight + variation)
            mesh_edges[edge] = new_weight
            await websocket.send(json.dumps({
                "type": "UPDATE_EDGE",
                "payload": { "source": edge[0], "target": edge[1], "weight": new_weight }
            }))

        await asyncio.sleep(2) 

async def main():
    print("Starting AEGIS Network Scanner on ws://localhost:8080")
    async with websockets.serve(network_scanner, "0.0.0.0", 8080):
        await asyncio.Future()

if __name__ == "__main__":
    asyncio.run(main())
