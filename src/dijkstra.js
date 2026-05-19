export function runDijkstra(nodes, edges, startNodeId, isDirected = false) {
  const distances = {};
  const previous = {};
  const unvisited = new Set();
  const graph = {};

  nodes.forEach(n => {
    distances[n.id] = Infinity;
    previous[n.id] = null;
    unvisited.add(n.id);
    graph[n.id] = [];
  });
  
  if (!startNodeId || !distances.hasOwnProperty(startNodeId)) return { distances, previous, steps: [] };

  distances[startNodeId] = 0;

  edges.forEach(e => {
    const weight = parseInt(e.label || 1, 10);
    if(graph[e.source]) graph[e.source].push({ node: e.target, weight, edgeId: e.id });
    if (!isDirected && graph[e.target]) {
      graph[e.target].push({ node: e.source, weight, edgeId: e.id });
    }
  });

  const steps = [];

  while (unvisited.size > 0) {
    let minNode = null;
    let minDistance = Infinity;
    for (let nodeId of unvisited) {
      if (distances[nodeId] < minDistance) {
        minDistance = distances[nodeId];
        minNode = nodeId;
      }
    }

    if (minNode === null) break;

    unvisited.delete(minNode);
    steps.push({ type: 'VISIT_NODE', nodeId: minNode, distance: minDistance });

    for (let neighbor of graph[minNode]) {
      if (unvisited.has(neighbor.node)) {
        steps.push({ type: 'CHECK_EDGE', source: minNode, target: neighbor.node, edgeId: neighbor.edgeId });
        let alt = distances[minNode] + neighbor.weight;
        if (alt < distances[neighbor.node]) {
          distances[neighbor.node] = alt;
          previous[neighbor.node] = minNode;
          steps.push({ type: 'UPDATE_DISTANCE', nodeId: neighbor.node, distance: alt, previous: minNode });
        }
      }
    }
  }

  return { distances, previous, steps };
}

export function getShortestPath(previous, targetNodeId) {
  const path = [];
  let curr = targetNodeId;
  if (!previous[curr]) return [curr]; // if no path, just return the node or empty?
  while (curr) {
    path.unshift(curr);
    curr = previous[curr];
  }
  return path;
}
